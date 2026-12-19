/**
 * Exhibit 1 — the two naive baselines, with real key wraps, so the cost of
 * each is counted in genuine AES-256-GCM operations, not asserted.
 */

import { randomBytes } from '../core/bytes'
import { encryptNaivePerRecipient, headerBytes } from '../core/broadcast'
import { csNodeKey } from '../core/cs'
import { aesGcmSeal, sealedSize } from '../core/primitives'
import { leafNode, N } from '../core/tree'
import { el, hexShort, resultLine, subLabel, verdictCard } from './dom'
import type { Lab } from './lab'

const REVOKEE = 6 // subscriber #7

export async function initNaivePanel(lab: Lab, mount: HTMLElement): Promise<void> {
  let revoked = false
  let revision = 0

  const grid = el('div', { class: 'naive-grid' })

  const toggle = el('button', { class: 'primary', type: 'button', id: 'naive-revoke' })
  const retry = el('button', { type: 'button', hidden: '', text: 'Retry comparison' })
  const controls = el('div', { class: 'controls-row' }, [toggle, retry])
  const summary = el('div', { role: 'status', 'aria-live': 'polite' })

  mount.append(controls, grid, summary)

  toggle.addEventListener('click', () => {
    revoked = !revoked
    void render(revoked)
  })
  retry.addEventListener('click', () => {
    if (retry.hidden || retry.getAttribute('aria-disabled') === 'true') return
    void render(revoked)
  })

  async function render(revoked: boolean): Promise<void> {
    const current = ++revision
    toggle.textContent = revoked
      ? `Restore subscriber ${subLabel(REVOKEE)}`
      : `Revoke subscriber ${subLabel(REVOKEE)}`
    grid.replaceChildren()
    summary.textContent = 'Updating the comparison…'
    retry.setAttribute('aria-disabled', 'true')

    try {
      await computeComparison(revoked, current)
      if (current !== revision) return
      if (document.activeElement === retry) toggle.focus()
      retry.hidden = true
    } catch {
      if (current === revision) {
        summary.textContent = 'The browser could not complete this comparison. Retry the current revocation setting.'
        retry.hidden = false
        retry.removeAttribute('aria-disabled')
      }
    }
  }

  async function computeComparison(revoked: boolean, current: number): Promise<void> {
    // --- Design A: one shared group key -------------------------------
    const cardA = el('div', { class: 'naive-card' })
    cardA.append(
      el('h3', { text: 'Design A — one shared group key' }),
      el('p', {
        class: 'panel-lead',
        text: 'A shared group key protects one session-key wrap per broadcast. Each view generates an independent example. In the revocation view, the broadcast uses the same replacement key that is wrapped separately for the remaining subscribers.',
      }),
    )
    // The broadcast and its one-time replacement envelopes must use the same group key.
    const groupKey = randomBytes(32)
    const sessionWrap = await aesGcmSeal(groupKey, randomBytes(32))
    const stackA = el('div', { class: 'entry-stack' }, [
      el('div', {
        class: 'entry-bar',
        text: `header entry 1/1 · wrap ${hexShort(sessionWrap.ct)} · ${sealedSize(sessionWrap)} wrapped-key bytes`,
      }),
    ])
    cardA.append(stackA)
    if (revoked) {
      const rekeyStack = el('div', { class: 'entry-stack' })
        let rekeyBytes = 0
      for (let u = 0; u < N; u++) {
        if (u === REVOKEE) continue
        const personal = await csNodeKey(lab.master, leafNode(u))
        const wrap = await aesGcmSeal(personal, groupKey)
        rekeyBytes += sealedSize(wrap)
        rekeyStack.append(
          el('div', {
            class: 'entry-bar',
            text: `group-key wrap → ${subLabel(u)} · ${hexShort(wrap.ct)}`,
          }),
        )
      }
      cardA.append(
        el('p', {
          text: `${subLabel(REVOKEE)} knows the group key, so locking them out means distributing the replacement key used above to each of the other 15 subscribers. The 15 wraps below protect that same key:`,
        }),
        rekeyStack,
        resultLine('Fresh group key', 'alarm', `15 subscriber wraps (${rekeyBytes} wrapped-key bytes)`),
      )
    } else {
      cardA.append(resultLine('Group key replacement', 'neutral', 'none required in the no-revocation example'))
    }

    // --- Design B: one wrap per recipient ------------------------------
    const cardB = el('div', { class: 'naive-card' })
    cardB.append(
      el('h3', { text: 'Design B — one wrap per subscriber' }),
      el('p', {
        class: 'panel-lead',
        text: 'Each subscriber has a personal key. Revocation drops that recipient’s wrap. Each broadcast pays for one session-key wrap per authorized recipient.',
      }),
    )
    const revokedSet = new Set(revoked ? [REVOKEE] : [])
    const { bc } = await encryptNaivePerRecipient(lab.master, revokedSet, 'naive baseline payload')
    const stackB = el('div', { class: 'entry-stack' })
    let shown = 0
    for (let u = 0; u < N; u++) {
      if (revokedSet.has(u)) {
        stackB.append(
          el('div', { class: 'entry-bar dud', text: `${subLabel(u)} · revoked — no entry` }),
        )
        continue
      }
      const entry = bc.header[shown++]
      stackB.append(
        el('div', {
          class: 'entry-bar',
          text: `header entry → ${subLabel(u)} · wrap ${hexShort(entry.wrap.ct)}`,
        }),
      )
    }
    cardB.append(
      stackB,
      resultLine(
        'Per-broadcast key wrapping',
        revoked ? 'warn' : 'neutral',
        `${bc.header.length} entries, ${headerBytes(bc)} wrapped-key bytes — one entry per authorized recipient`,
      ),
      resultLine('Keys reissued', 'ok', 'none — revocation is just dropping a wrap'),
    )

    // --- The takeaway ---------------------------------------------------
    if (current !== revision) return
    grid.replaceChildren(cardA, cardB)
    summary.replaceChildren(
      verdictCard('warn', [
        resultLine('Design A cost', revoked ? 'alarm' : 'neutral', revoked ? '1 broadcast wrap, plus 15 one-time replacement-key wraps' : '1 broadcast wrap. Revocation also requires one replacement-key wrap per remaining subscriber.'),
        resultLine('Design B cost', 'neutral', `${revoked ? 15 : 16} header entries on every broadcast`),
        resultLine(
          'The question',
          'warn',
          'Exhibit 2 keeps receivers’ installed keys and changes which sets receive a wrap. The number of wraps depends on the revocation pattern.',
        ),
      ]),
    )
  }

  await render(revoked)
}
