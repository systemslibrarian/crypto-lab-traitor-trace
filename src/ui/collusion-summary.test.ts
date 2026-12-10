import { describe, expect, it } from 'vitest'
import { summarizeTraceCandidates } from './collusion-summary'

describe('classroom trace verdicts', () => {
  it('distinguishes matching samples under the two decoder assumptions', () => {
    expect(summarizeTraceCandidates([2, 0, 1], [0, 2], 3, true).tone).toBe('ok')
    const result = summarizeTraceCandidates([2, 0, 1], [0, 2], 3, false)
    expect(result.tone).toBe('warn')
    expect(result.verdict).toContain('outside the guarantee')
  })

  it('counts a candidate outside the configured set without naming a person', () => {
    const result = summarizeTraceCandidates([1, 1, 0], [0, 2], 3, false)
    expect(result.tone).toBe('alarm')
    expect(result.tally).toBe('1 matched the configured credentials · 1 outside the configured set · 1 inconclusive (3 traces)')
    expect(result.verdict).toContain('keys were absent')
  })

  it('keeps empty and partial candidate counts inconclusive', () => {
    for (const counts of [[0, 0, 0], [1, 0, 0]]) {
      const result = summarizeTraceCandidates(counts, [0, 2], 3, true)
      expect(result.tone).toBe('warn')
      expect(result.verdict).toContain('no candidate credential')
    }
  })
})
