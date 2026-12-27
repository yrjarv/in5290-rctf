import { describe, expect, test } from 'bun:test'
import type { DatabaseClient } from '@rctf/db'
import RegexFlagProvider from '../../../../apps/api/src/providers/flags/regex'
import { FlagVerifyStatus } from '../../../../apps/api/src/providers/flags/base'
import { parseChallengeMetadata } from '../../../../apps/api/src/services/gitops-metadata'

const regexProvider = new RegexFlagProvider()
const flagContext = {
  db: {} as DatabaseClient,
  teamId: 'test-team',
  challengeId: 'test-challenge',
}

describe('parseChallengeMetadata', () => {
  test('maps the supported fields and fixes both score bounds to points', () => {
    const parsed = parseChallengeMetadata(
      {
        name: 'Inspect Me',
        author: 'not stored',
        description: 'Find the flag.',
        flag: 'flag{inspect_me}',
        hidden: true,
        releaseTime: '2027-01-15 12:30:45',
        points: 400,
      },
      'web',
      'web/inspect_me/chall.json'
    )

    expect(parsed).toEqual({
      category: 'web',
      data: {
        name: 'Inspect Me',
        description: 'Find the flag.',
        category: 'web',
        flags: [
          {
            provider: 'flags/static',
            config: { flag: 'flag{inspect_me}' },
          },
        ],
        points: { min: 400, max: 400 },
        hidden: true,
        releaseTime: new Date(2027, 0, 15, 12, 30, 45).getTime(),
      },
    })
  })

  test('accepts null release time and ignores extra metadata', () => {
    const parsed = parseChallengeMetadata(
      {
        name: 'Survey',
        description: 'Feedback form.',
        flag: 'flag{survey}',
        hidden: false,
        releaseTime: null,
        points: 300,
        author: 'organizer',
        tags: ['ignored'],
      },
      'misc',
      'misc/survey/chall.json'
    )

    expect(parsed.data.points).toEqual({ min: 300, max: 300 })
    expect(parsed.data.hidden).toBe(false)
    expect(parsed.data.releaseTime).toBeNull()
    expect(parsed.data).not.toHaveProperty('author')
    expect(parsed.data).not.toHaveProperty('tags')
  })

  test('supports case-insensitive regex flags that match within a submission', async () => {
    const parsed = parseChallengeMetadata(
      {
        name: 'Capital',
        description: 'Name the capital.',
        flag: { pattern: 'Oslo', caseSensitive: false },
        hidden: false,
        releaseTime: null,
        points: 100,
      },
      'misc',
      'misc/capital/chall.json'
    )
    const flag = parsed.data.flags![0]!

    expect(flag).toEqual({
      provider: 'flags/regex',
      config: { pattern: 'Oslo', flags: 'i' },
    })
    expect(
      (
        await regexProvider.verify(
          flag.config,
          'Norwegian Capital Oslo',
          flagContext
        )
      ).status
    ).toBe(FlagVerifyStatus.ACCEPTED)
    expect(
      (await regexProvider.verify(flag.config, 'oslo', flagContext)).status
    ).toBe(FlagVerifyStatus.ACCEPTED)
    expect(
      (await regexProvider.verify(flag.config, 'Stockholm', flagContext)).status
    ).toBe(FlagVerifyStatus.REJECTED)
  })

  test('respects caseSensitive for regex flags', async () => {
    const parsed = parseChallengeMetadata(
      {
        name: 'Capital',
        description: 'Name the capital.',
        flag: { pattern: 'Oslo', caseSensitive: true },
        hidden: false,
        releaseTime: null,
        points: 100,
      },
      'misc',
      'misc/capital/chall.json'
    )
    const flag = parsed.data.flags![0]!

    expect(flag.config).toEqual({ pattern: 'Oslo', flags: '' })
    expect(
      (await regexProvider.verify(flag.config, 'oslo', flagContext)).status
    ).toBe(FlagVerifyStatus.REJECTED)
  })

  test('rejects invalid scores', () => {
    expect(() =>
      parseChallengeMetadata(
        {
          name: 'Survey',
          description: 'Feedback form.',
          flag: 'flag{survey}',
          hidden: false,
          releaseTime: null,
          points: -1,
        },
        'misc',
        'misc/survey/chall.json'
      )
    ).toThrow('points must be a non-negative integer')
  })

  test('rejects invalid regex flags', () => {
    expect(() =>
      parseChallengeMetadata(
        {
          name: 'Invalid Regex',
          description: 'Invalid pattern.',
          flag: { pattern: '[', caseSensitive: true },
          hidden: false,
          releaseTime: null,
          points: 100,
        },
        'misc',
        'misc/invalid-regex/chall.json'
      )
    ).toThrow('flag.pattern must be a valid regular expression')
  })

  test('rejects invalid release time formats and dates', () => {
    const metadata = {
      name: 'Survey',
      description: 'Feedback form.',
      flag: 'flag{survey}',
      hidden: false,
      points: 300,
    }

    expect(() =>
      parseChallengeMetadata(
        { ...metadata, releaseTime: '2027-01-15T12:30:45Z' },
        'misc',
        'misc/survey/chall.json'
      )
    ).toThrow('releaseTime must use yyyy-mm-dd hh:mm:ss format or be null')

    expect(() =>
      parseChallengeMetadata(
        { ...metadata, releaseTime: '2027-02-30 12:30:45' },
        'misc',
        'misc/survey/chall.json'
      )
    ).toThrow('releaseTime is not a valid local date and time')
  })
})
