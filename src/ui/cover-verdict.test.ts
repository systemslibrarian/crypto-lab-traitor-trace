import { describe, expect, it } from 'vitest'
import { assessCoverReadback } from './cover-verdict'

describe('the classroom cover verdict', () => {
  const absent = { entryIndex: null, opened: false, plaintext: null }
  const failed = { entryIndex: 0, opened: false, plaintext: null }
  const opened = { entryIndex: 0, opened: true, plaintext: 'lesson' }

  it('distinguishes an absent entry from an authorized opening failure', () => {
    expect(assessCoverReadback(absent, false, 'lesson').result).toBe('missingEntry')
    expect(assessCoverReadback(failed, false, 'lesson').result).toBe('openingFailed')
  })

  it('only treats a revoked subscriber as locked out when no entry was found', () => {
    expect(assessCoverReadback(absent, true, 'lesson').result).toBe('lockedOut')
    expect(assessCoverReadback(failed, true, 'lesson').result).toBe('revokedEntry')
    expect(assessCoverReadback(opened, true, 'lesson').result).toBe('revokedOpen')
  })

  it('requires exact authorized readback, including the empty string', () => {
    expect(assessCoverReadback(opened, false, 'lesson').result).toBe('authorized')
    expect(assessCoverReadback(opened, false, 'else').result).toBe('messageMismatch')
    expect(assessCoverReadback({ ...opened, plaintext: '' }, false, '').result).toBe('authorized')
  })
})
