import type { ChallengeData } from '@rctf/db'
import { createDefaultFlag } from '../providers/flags'

type ChallengeMetadata = {
  name: string
  description: string
  flag: string
  points: number
  hidden: boolean
  releaseTime: string | null
}

export type GitOpsChallenge = {
  category: string
  data: Partial<ChallengeData>
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const requiredString = (
  value: unknown,
  field: string,
  filePath: string
): string => {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(`${filePath}: ${field} must be a non-empty string`)
  }
  return value
}

const requiredBoolean = (
  value: unknown,
  field: string,
  filePath: string
): boolean => {
  if (typeof value !== 'boolean') {
    throw new Error(`${filePath}: ${field} must be a boolean`)
  }
  return value
}

const parseLocalReleaseTime = (
  value: unknown,
  filePath: string
): number | null => {
  if (value === null) return null
  if (typeof value !== 'string') {
    throw new Error(
      `${filePath}: releaseTime must use yyyy-mm-dd hh:mm:ss format or be null`
    )
  }

  const match = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(value)
  if (!match) {
    throw new Error(
      `${filePath}: releaseTime must use yyyy-mm-dd hh:mm:ss format or be null`
    )
  }

  const [year, month, day, hour, minute, second] = match.slice(1).map(Number)
  const localDate = new Date(0)
  localDate.setFullYear(year!, month! - 1, day!)
  localDate.setHours(hour!, minute!, second!, 0)

  if (
    localDate.getFullYear() !== year ||
    localDate.getMonth() !== month! - 1 ||
    localDate.getDate() !== day ||
    localDate.getHours() !== hour ||
    localDate.getMinutes() !== minute ||
    localDate.getSeconds() !== second
  ) {
    throw new Error(
      `${filePath}: releaseTime is not a valid local date and time`
    )
  }

  return localDate.getTime()
}

export const parseChallengeMetadata = (
  value: unknown,
  category: string,
  filePath: string
): GitOpsChallenge => {
  if (!isRecord(value)) {
    throw new Error(`${filePath}: challenge metadata must be a JSON object`)
  }

  const name = requiredString(value.name, 'name', filePath)
  const description = requiredString(value.description, 'description', filePath)
  const flag = requiredString(value.flag, 'flag', filePath)
  const points = value.points
  if (
    typeof points !== 'number' ||
    !Number.isSafeInteger(points) ||
    points < 0
  ) {
    throw new Error(`${filePath}: points must be a non-negative integer`)
  }

  const hidden = requiredBoolean(value.hidden, 'hidden', filePath)
  const releaseTime = parseLocalReleaseTime(value.releaseTime, filePath)

  const metadata: ChallengeMetadata = {
    name,
    description,
    flag,
    points,
    hidden,
    releaseTime,
  }

  return {
    category,
    data: {
      name: metadata.name,
      description: metadata.description,
      category,
      flags: [createDefaultFlag(metadata.flag)],
      points: { min: metadata.points, max: metadata.points },
      hidden: metadata.hidden,
      releaseTime: metadata.releaseTime,
    },
  }
}
