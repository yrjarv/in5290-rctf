import type { Challenge, ChallengeData, DatabaseClient } from '@rctf/db'
import {
  applyChallengeConfigChange,
  scoringConfigChanged,
} from './solve-points'
import {
  deleteChallenge,
  getPrivateChallenges,
  upsertChallenge,
} from './challenges'
import { forceLeaderboardUpdate } from '../workers'
import type { TypedRedis } from '../cache/scripts'
import type { PinoLogger } from 'hono-pino'
import { parseChallengeMetadata, type GitOpsChallenge } from './gitops-metadata'
import {
  chmod,
  mkdtemp,
  readdir,
  readFile,
  rm,
  writeFile,
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, relative, sep } from 'node:path'

export type GitOpsResult = {
  created: number
  replaced: number
  deleted: number
}

const challengeKey = (name: string, category: string): string =>
  JSON.stringify([name, category])

const managedData = (challenge: {
  name: string
  description: string
  category: string
  flags: ChallengeData['flags']
  points: ChallengeData['points']
  hidden?: boolean
  releaseTime?: number | null
}) => ({
  name: challenge.name,
  description: challenge.description,
  category: challenge.category,
  flags: challenge.flags,
  points: challenge.points,
  hidden: challenge.hidden ?? false,
  releaseTime: challenge.releaseTime ?? null,
})

const matchesMetadata = (
  current: Challenge,
  incoming: GitOpsChallenge
): boolean =>
  JSON.stringify(managedData(current.data)) ===
  JSON.stringify(managedData(incoming.data as ChallengeData))

const listChallengeFiles = async (directory: string): Promise<string[]> => {
  const files: string[] = []
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const fullPath = join(directory, entry.name)
    if (entry.isDirectory()) {
      files.push(...(await listChallengeFiles(fullPath)))
    } else if (entry.isFile() && entry.name === 'chall.json') {
      files.push(fullPath)
    }
  }
  return files.sort()
}

const readChallenges = async (
  sourceRoot: string
): Promise<GitOpsChallenge[]> => {
  const files = await listChallengeFiles(sourceRoot)
  const parsed: GitOpsChallenge[] = []
  const seen = new Set<string>()

  for (const filePath of files) {
    const relativeDirectory = relative(sourceRoot, dirname(filePath))
    const pathParts = relativeDirectory.split(sep)
    if (pathParts.length !== 2 || pathParts.some(part => part.length === 0)) {
      throw new Error(`${filePath}: expected <category>/<challenge>/chall.json`)
    }
    const category = pathParts[0]!
    let metadata: unknown
    try {
      metadata = JSON.parse(await readFile(filePath, 'utf8'))
    } catch (error) {
      throw new Error(`${filePath}: could not parse challenge JSON`, {
        cause: error,
      })
    }

    const challenge = parseChallengeMetadata(metadata, category, filePath)
    const key = challengeKey(challenge.data.name!, challenge.category)
    if (seen.has(key)) {
      throw new Error(
        `${filePath}: duplicate challenge name and category in GitOps repository`
      )
    }
    seen.add(key)
    parsed.push(challenge)
  }

  return parsed
}

export const syncChallengesFromDirectory = async (
  db: DatabaseClient,
  redis: TypedRedis,
  logger: PinoLogger,
  sourceRoot: string
): Promise<GitOpsResult> => {
  const incomingChallenges = await readChallenges(sourceRoot)
  const existingChallenges = await getPrivateChallenges(db)
  const remaining = new Map<string, Challenge>()

  for (const challenge of existingChallenges) {
    const key = challengeKey(challenge.data.name, challenge.data.category)
    if (remaining.has(key)) {
      throw new Error(
        `rCTF contains duplicate challenge name and category: ${challenge.data.name} (${challenge.data.category})`
      )
    }
    remaining.set(key, challenge)
  }

  const result: GitOpsResult = { created: 0, replaced: 0, deleted: 0 }
  for (const incoming of incomingChallenges) {
    const name = incoming.data.name!
    const key = challengeKey(name, incoming.category)
    const existing = remaining.get(key)
    if (!existing) {
      await upsertChallenge(db, crypto.randomUUID(), incoming.data)
      result.created++
      continue
    }

    remaining.delete(key)
    if (matchesMetadata(existing, incoming)) continue

    const updated = await upsertChallenge(db, existing.id, incoming.data)
    if (scoringConfigChanged(existing.data, updated.data)) {
      await applyChallengeConfigChange(db, redis, logger, existing.id)
    }
    result.replaced++
  }

  for (const challenge of remaining.values()) {
    await deleteChallenge(db, challenge.id)
    result.deleted++
  }

  forceLeaderboardUpdate(redis)
  return result
}

const shellQuote = (value: string): string =>
  `'${value.replaceAll("'", "'\\''")}'`

export const syncChallengesFromGit = async (
  db: DatabaseClient,
  redis: TypedRedis,
  logger: PinoLogger
): Promise<GitOpsResult> => {
  const repositoryUrl = process.env.IN5290_GITHUB_URL
  const sshKey = process.env.IN5290_GITHUB_SSH_KEY
  if (!repositoryUrl || !sshKey) {
    throw new Error(
      'IN5290_GITHUB_URL and IN5290_GITHUB_SSH_KEY must both be configured'
    )
  }

  const tempRoot = await mkdtemp(join(tmpdir(), 'rctf-gitops-'))
  const keyPath = join(tempRoot, 'github-key')
  const checkoutPath = join(tempRoot, 'repository')
  try {
    await writeFile(keyPath, `${sshKey.replaceAll('\\n', '\n').trim()}\n`, {
      mode: 0o600,
    })
    await chmod(keyPath, 0o600)

    const clone = Bun.spawn(
      ['git', 'clone', '--depth', '1', '--', repositoryUrl, checkoutPath],
      {
        env: {
          ...process.env,
          GIT_TERMINAL_PROMPT: '0',
          GIT_SSH_COMMAND: `ssh -i ${shellQuote(keyPath)} -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new`,
        },
        stdout: 'pipe',
        stderr: 'pipe',
      }
    )
    const [stderr, exitCode] = await Promise.all([
      new Response(clone.stderr).text(),
      clone.exited,
    ])
    if (exitCode !== 0) {
      throw new Error(`git clone failed with exit code ${exitCode}: ${stderr}`)
    }

    return await syncChallengesFromDirectory(db, redis, logger, checkoutPath)
  } finally {
    await rm(tempRoot, { recursive: true, force: true })
  }
}
