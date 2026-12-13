/**
 * Exhibit 3 — build a pirate decoder from real subscriber keys, then hunt it
 * with real probe ciphertexts. Ends with the trace-and-revoke loop.
 */

import { encryptBroadcast } from '../core/broadcast'
import {
  decoderOpens,
  pirateDecode,
  traceTraitor,
  type PirateDecoder,
  type TraceStep,
} from '../core/trace'
import { N } from '../core/tree'
import { el, pause, resultLine, subLabel, verdictCard, clear } from './dom'
import type { Lab } from './lab'
import { EMPTY_DECODER_SETTING, scenarioGet, scenarioSet, scenarioSubscribers } from './scenario'

export async function initTracePanel(lab: Lab, mount: HTMLElement): Promise<void> {
  let decoder: PirateDecoder | null = null
  let traitors: number[] = []
  const revoked = new Set<number>()
  let busy = false

  // --- traitor pickers --------------------------------------------------
  const urlTraitors = scenarioSubscribers('t')
  const hasDecoderSetting = urlTraitors.length > 0 || scenarioGet('t') === EMPTY_DECODER_SETTING
  const initialTraitors = new Set(hasDecoderSetting ? urlTraitors : [11])
  const checks: HTMLInputElement[] = []
  const checkGrid = el('div', { class: 'trait-checks' })
  for (let u = 0; u < N; u++) {
    const input = el('input', { type: 'checkbox', id: `traitor-${u}` }) as HTMLInputElement
    if (initialTraitors.has(u)) input.checked = true // a default so one click can start
    checks.push(input)
    checkGrid.append(el('label', { for: `traitor-${u}` }, [input, ` ${subLabel(u)}`]))
  }

  const buildBtn = el('button', { class: 'primary', type: 'button', id: 'build-decoder', text: 'Build the pirate decoder' })
  const traceBtn = el('button', { class: 'primary', type: 'button', id: 'run-trace', text: 'Run the trace' }) as HTMLButtonElement
  traceBtn.disabled = true

  const decoderBox = el('div', { 'aria-live': 'polite' })
  const probeLog = el('ol', { class: 'probe-log', 'aria-live': 'polite', 'aria-label': 'Probe transcript' })
  const verdictBox = el('div', { 'aria-live': 'polite' })

  mount.append(
    el('p', { text: 'Choose whose keys get copied into the box (any number — one is the classic case, two sets up Exhibit 4):' }),
    checkGrid,
    el('div', { class: 'controls-row' }, [buildBtn, traceBtn]),
    decoderBox,
    probeLog,
    verdictBox,
  )

  mount.insertAdjacentHTML(
    'beforeend',
    `<details class="expert"><summary>When the single-credential model works</summary>
      <p>The exercise assumes a decoder returns plaintext whenever it can open the input.
      With one eligible credential, the probe responses then change from plaintext to silence
      at one boundary. The search uses that boundary to name a candidate credential.
      A response policy outside this model can invalidate the inference.</p>
    </details>`,
  )

  buildBtn.addEventListener('click', async () => {
    if (busy) return
    traitors = checks.flatMap((c, u) => (c.checked ? [u] : []))
    scenarioSet({ t: traitors.map((u) => String(u + 1)).join(',') || EMPTY_DECODER_SETTING })
    revoked.clear()
    decoder = { rings: traitors.map((u) => lab.rings[u]) }
    clear(probeLog)
    clear(verdictBox)
    busy = true
    traceBtn.disabled = true
    buildBtn.disabled = true
    try {
      await showDecoder()
    } finally {
      buildBtn.disabled = false
      busy = false
    }
  })

  async function showDecoder(): Promise<void> {
    clear(decoderBox)
    if (!decoder) return
    if (traitors.length === 0) {
      decoderBox.append(
        verdictCard('warn', [
          resultLine('Decoder', 'warn', 'an empty box — nobody’s keys inside, nothing to trace'),
        ]),
      )
      traceBtn.disabled = true
      return
    }
    const { bc } = await encryptBroadcast(lab.master, 'sd', new Set(), 'subscriber-only broadcast')
    const opened = await decoderOpens(decoder, bc)
    const didOpen = opened !== null
    decoderBox.append(
      verdictCard(didOpen ? 'alarm' : 'warn', [
        el('h3', { text: `A pirate decoder appears (${traitors.length} key ${traitors.length === 1 ? 'set' : 'sets'} inside — the tracer doesn't know that)` }),
        resultLine('AES-GCM result', didOpen ? 'ok' : 'neutral', didOpen ? `opened a subscribers-only broadcast: “${opened}”` : 'no plaintext returned for this broadcast'),
        resultLine('Security verdict', didOpen ? 'alarm' : 'neutral', didOpen
          ? 'BREACH — this decoder opened the subscribers-only broadcast'
          : 'Inconclusive — this broadcast did not establish a breach'),
      ]),
    )
    traceBtn.disabled = !didOpen
  }

  traceBtn.addEventListener('click', () => {
    if (busy || !decoder) return
    void runTrace()
  })

  async function renderStep(step: TraceStep): Promise<void> {
    const cells = el('span', { class: 'probe-cells', 'aria-hidden': 'true' })
    for (let u = 0; u < N; u++) {
      const cls = revoked.has(u) ? 'probe-cell gone' : u < step.boundary ? 'probe-cell dud' : 'probe-cell'
      cells.append(el('span', { class: cls, text: revoked.has(u) ? '·' : u < step.boundary ? 'd' : 'k' }))
    }
    const duds = [...Array(N).keys()].filter((u) => !revoked.has(u) && u < step.boundary).length
    const reals = [...Array(N).keys()].filter((u) => !revoked.has(u) && u >= step.boundary).length
    const row = el('li', { class: 'probe-row' }, [
      el('span', { text: `probe b=${step.boundary}` }),
      cells,
      el('span', { class: 'decoder-chip' }, [
        el('span', { class: step.decrypted ? 'status-ok' : 'status-neutral', text: step.decrypted ? '✓ box decrypted' : '— box silent' }),
      ]),
      el('span', {
        class: 'panel-lead',
        text: `${duds} dud + ${reals} real entries · suspects now ${subLabel(step.lo)}…${subLabel(Math.max(step.lo, step.hi - 1))}`,
      }),
    ])
    probeLog.append(row)
    await pause(420)
  }

  async function runTrace(): Promise<void> {
    if (!decoder) return
    busy = true
    traceBtn.disabled = true
    buildBtn.disabled = true
    clear(probeLog)
    clear(verdictBox)
    try {
      const result = await traceTraitor(lab.master, decoder, 'greedy', () => 0, revoked, renderStep)
      if (result.accused === null) {
        verdictBox.append(
          verdictCard('warn', [
            resultLine('Opening probe', 'neutral', 'the decoder returned no plaintext for this input'),
            resultLine('Trace status', 'neutral', 'inconclusive: no candidate credential was identified'),
          ]),
        )
        return
      }
      const accused = result.accused
      const truthful = traitors.includes(accused)
      const lines = [
        el('h3', { text: 'Candidate credential' }),
        resultLine('Tracer output', 'neutral', `subscriber ${subLabel(accused)}’s credential is the candidate (${result.steps.length} probes)`),
        resultLine(
          'Ground truth',
          truthful ? 'ok' : 'alarm',
          truthful
            ? `CORRECT — you did copy ${subLabel(accused)}’s keys into the box`
            : `MISMATCH — that credential was absent from the configured keys (${traitors.map(subLabel).join(', ')})`,
        ),
      ]
      const card = verdictCard(truthful ? 'ok' : 'alarm', lines)
      const revokeBtn = el('button', { class: 'primary', type: 'button', id: 'revoke-accused', text: `Revoke ${subLabel(accused)} and rebroadcast` })
      revokeBtn.addEventListener('click', () => void revokeAndRetest(accused))
      card.append(el('div', { class: 'controls-row' }, [revokeBtn]))
      verdictBox.append(card)
    } finally {
      busy = false
      traceBtn.disabled = false
      buildBtn.disabled = false
    }
  }

  async function revokeAndRetest(accused: number): Promise<void> {
    if (!decoder || busy) return
    busy = true
    try {
      revoked.add(accused)
      const { bc } = await encryptBroadcast(lab.master, 'sd', revoked, 'broadcast after revocation')
      const answer = await pirateDecode(decoder, bc, 'greedy', () => 0)
      const alive = answer.output !== null
      const lines = [
        el('h3', { text: `After revoking ${[...revoked].map(subLabel).join(', ')}` }),
        resultLine('Eligible subscribers', 'neutral', `${N - revoked.size} remain eligible; the header carries ${bc.header.length} wraps`),
        resultLine(
          'Pirate box vs new broadcast',
          alive ? 'alarm' : 'ok',
          alive
            ? 'opened this broadcast after revocation'
            : 'returned no plaintext for this broadcast',
        ),
        resultLine(
          'Security verdict',
          alive ? 'warn' : 'ok',
          alive ? 'the configured decoder still has access in this trial' : 'access stopped for the configured decoder in this trial',
        ),
      ]
      verdictBox.append(verdictCard(alive ? 'warn' : 'ok', lines))
    } finally {
      busy = false
    }
  }
}
