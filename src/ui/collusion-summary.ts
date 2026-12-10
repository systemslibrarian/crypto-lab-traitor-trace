export function summarizeTraceCandidates(
  counts: readonly number[],
  configured: readonly number[],
  runs: number,
  alwaysDecrypt: boolean,
) {
  const named = counts.reduce((sum, count) => sum + count, 0)
  const matching = configured.reduce((sum, index) => sum + counts[index], 0)
  const outside = named - matching
  const inconclusive = runs - named
  const tally = `${matching} matched the configured credentials · ${outside} outside the configured set · ${inconclusive} inconclusive (${runs} traces)`

  if (outside > 0) {
    return {
      tone: 'alarm',
      tally,
      verdict: 'CANDIDATE OUTSIDE THE CONFIGURED SET — the tracer named a credential whose keys were absent from the simulated decoder.',
    } as const
  }
  if (inconclusive > 0) {
    return {
      tone: 'warn',
      tally,
      verdict: 'INCONCLUSIVE — at least one trace identified no candidate credential.',
    } as const
  }
  if (!alwaysDecrypt) {
    return {
      tone: 'warn',
      tally,
      verdict: 'ALL CANDIDATES MATCHED IN THIS BATCH — the selected strategy falls outside the guarantee.',
    } as const
  }
  return {
    tone: 'ok',
    tally,
    verdict: 'ALL CANDIDATES MATCHED — under this model, the always-decrypt decoder with an eligible credential yields a configured credential.',
  } as const
}
