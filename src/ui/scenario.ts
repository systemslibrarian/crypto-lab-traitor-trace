/**
 * Shareable, deterministic scenario state, serialized in the URL hash so a
 * lecture slide or bug report can link the exact configuration under
 * discussion: #m=sd&r=7,12&s=1&t=12&ca=4&cb=13&st=evasive&seed=123456
 *
 * Keys (all human-facing numbers 1-indexed):
 *   m    cover method (cs|sd)              s    selected subscriber
 *   r    revoked subscribers, comma list   t    decoder key sets (Exhibit 3)
 *   ca/cb collusion traitors               st   collusion strategy
 *   seed collusion PRNG seed (reproduces the histogram exactly)
 *
 * Theme is deliberately NOT encoded: the shared fleet top bar owns the theme
 * contract (localStorage + toggle), and a URL override would fight it.
 */

import type { Method } from '../core/broadcast'

const state = new URLSearchParams(location.hash.replace(/^#/, ''))
const scenarioChanges = new EventTarget()
export const EMPTY_DECODER_SETTING = 'none'

export function scenarioGet(key: string): string | null {
  return state.get(key)
}

/** Parse a 1-indexed subscriber list like "7,12" into internal 0..15 indices. */
export function scenarioSubscribers(key: string): number[] {
  const raw = scenarioGet(key)
  if (!raw) return []
  return [...new Set(
    raw
      .split(',')
      .map((s) => Number.parseInt(s.trim(), 10) - 1)
      .filter((u) => Number.isInteger(u) && u >= 0 && u < 16),
  )]
}

/** Merge keys into the hash (null deletes). Uses replaceState: no history spam. */
export function scenarioSet(entries: Record<string, string | null>): void {
  const previous = state.toString()
  for (const [k, v] of Object.entries(entries)) {
    if (v === null || v === '') state.delete(k)
    else state.set(k, v)
  }
  const hash = state.toString()
  history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search)
  if (hash !== previous) scenarioChanges.dispatchEvent(new Event('change'))
}

const singleSubscriber = /^(?:[1-9]|1[0-6])$/
const subscriberList = /^(?:[1-9]|1[0-6])(?:,(?:[1-9]|1[0-6]))*$/

export function readCoverScenario(settings = state): { method: Method | null; revoked: number[]; selected: number | null; invalid: boolean } {
  const method = settings.get('m') ?? 'sd'
  const rawRevoked = settings.get('r')
  const rawSelected = settings.get('s')
  const repeatedMethod = settings.getAll('m').length > 1
  const badRevoked = settings.getAll('r').length > 1 || (rawRevoked !== null && !subscriberList.test(rawRevoked))
  const badSelected = settings.getAll('s').length > 1 || (rawSelected !== null && !singleSubscriber.test(rawSelected))
  return {
    method: !repeatedMethod && (method === 'cs' || method === 'sd') ? method : null,
    revoked: rawRevoked === null || badRevoked ? [] : rawRevoked.split(',').map((value) => Number(value) - 1),
    selected: rawSelected === null || badSelected ? null : Number(rawSelected) - 1,
    invalid: badRevoked || badSelected,
  }
}

const settingPatterns: Readonly<Record<string, RegExp>> = {
  m: /^(?:cs|sd)$/,
  s: singleSubscriber,
  r: subscriberList,
  t: subscriberList,
  ca: singleSubscriber,
  cb: singleSubscriber,
  st: /^(?:greedy|evasive)$/,
  seed: /^[0-9]{1,16}$/,
}

function shareableScenarioUrl(): string {
  const url = new URL(location.origin)
  url.pathname = location.pathname
  const settings = new URLSearchParams()
  for (const [key, pattern] of Object.entries(settingPatterns)) {
    const value = scenarioGet(key)
    if (key === 't' && value === EMPTY_DECODER_SETTING) {
      settings.set(key, value)
      continue
    }
    if (value && pattern.test(value) && (key !== 'seed' || Number.isSafeInteger(Number(value)))) {
      settings.set(key, value)
    }
  }
  url.hash = settings.toString()
  return url.href
}

/** The copy-link control; feedback lands in an aria-live status span. */
export function createCopyLinkControl(): HTMLElement {
  const wrap = document.createElement('span')
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.id = 'copy-scenario'
  btn.textContent = '🔗 Copy scenario link'
  const status = document.createElement('span')
  status.setAttribute('role', 'status')
  status.setAttribute('aria-live', 'polite')
  status.className = 'copy-status'
  const manual = document.createElement('a')
  manual.hidden = true
  manual.textContent = 'Scenario settings link'
  const earlierSettings = ' Earlier settings copied. Copy again for the current settings.'
  let copiedLink: string | null = null
  scenarioChanges.addEventListener('change', () => {
    const link = shareableScenarioUrl()
    if (!manual.hidden) manual.href = link
    if (copiedLink !== null && copiedLink !== link) {
      copiedLink = null
      status.textContent = earlierSettings
    }
  })
  let copying = false
  btn.addEventListener('click', async () => {
    if (copying) return
    const link = shareableScenarioUrl()
    copying = true
    btn.setAttribute('aria-disabled', 'true')
    copiedLink = null
    manual.hidden = true
    status.textContent = ' Copying settings…'
    try {
      await navigator.clipboard.writeText(link)
      if (link === shareableScenarioUrl()) {
        copiedLink = link
        status.textContent = ' ✓ settings copied — broadcast text and session keys stay in this tab'
      } else {
        status.textContent = earlierSettings
      }
    } catch {
      status.textContent = ' Clipboard copy failed. Copy the link manually. '
      manual.href = shareableScenarioUrl()
      manual.hidden = false
    } finally {
      copying = false
      btn.removeAttribute('aria-disabled')
    }
  })
  wrap.append(btn, status, manual)
  return wrap
}
