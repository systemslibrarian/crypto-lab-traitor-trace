/**
 * Exhibit 2 — the subset cover. Every click recomputes the real cover, runs
 * a real AES-256-GCM broadcast, and tests all sixteen decoders against it.
 */

import {
  encryptBroadcast,
  subscriberDecrypt,
  type Broadcast,
  type DecryptReport,
  type Method,
} from '../core/broadcast'
import { bytesEq } from '../core/bytes'
import { csCover } from '../core/cs'
import { sdCover } from '../core/sd'
import { aesGcmOpen, sealedSize } from '../core/primitives'
import { leafNode, leavesUnder, N, pathToRoot, ROOT } from '../core/tree'
import { el, hexShort, resultLine, subLabel, verdictCard, clear } from './dom'
import { assessCoverReadback } from './cover-verdict'
import { rangeLabel, type Lab } from './lab'
import { createCopyLinkControl, readCoverScenario, scenarioSet } from './scenario'
import { createTreeView } from './tree-view'

const MAX_MESSAGE_UNITS = 120

function describeCsNode(node: number): string {
  if (node === ROOT) return 'everyone (whole tree)'
  return `node ${node} → ${rangeLabel(leavesUnder(node))}`
}

function describeSdSubset(i: number, j: number | null): string {
  if (j === null) return 'everyone (no exclusions)'
  return `S(${i} ∖ ${j}) → ${rangeLabel(leavesUnder(i))} except ${rangeLabel(leavesUnder(j))}`
}

export async function initCoverPanel(lab: Lab, mount: HTMLElement): Promise<void> {
  const initial = readCoverScenario()
  let method: Method | null = initial.method
  const revoked = new Set(initial.revoked)
  let invalidScenario = initial.invalid
  let message = 'This month’s licensed-content session key is inside.'
  let selected = initial.selected
  let lastBroadcast: Broadcast | null = null
  let lastSessionKey: Uint8Array | null = null
  let lastReports: DecryptReport[] = []
  let runToken = 0
  let detailToken = 0

  const tree = createTreeView((u) => {
    invalidScenario = false
    if (revoked.has(u)) revoked.delete(u)
    else revoked.add(u)
    void refresh()
  })

  // --- controls -------------------------------------------------------
  const methodSet = el('fieldset', {}, [el('legend', { text: 'Cover method' })])
  for (const [value, label] of [
    ['sd', 'Subset difference (SD)'],
    ['cs', 'Complete subtree (CS)'],
  ] as const) {
    const input = el('input', { type: 'radio', name: 'cover-method', value, id: `method-${value}` }) as HTMLInputElement
    input.checked = value === method
    input.addEventListener('change', () => {
      method = value
      void refresh()
    })
    methodSet.append(el('label', { for: `method-${value}` }, [input, ` ${label}`]))
    methodSet.append(el('span', { text: ' ' }))
  }

  const presetBtn = el('button', { type: 'button', class: 'primary', id: 'cover-preset', text: 'Revoke #7 + #12' })
  presetBtn.addEventListener('click', () => {
    invalidScenario = false
    revoked.clear()
    revoked.add(6)
    revoked.add(11)
    void refresh()
  })
  const clearBtn = el('button', { type: 'button', id: 'cover-clear', text: 'Restore everyone' })
  clearBtn.addEventListener('click', () => {
    invalidScenario = false
    revoked.clear()
    void refresh()
  })

  const msgInput = el('textarea', {
    rows: '2',
    id: 'cover-msg',
    'aria-describedby': 'cover-message-limit',
  }) as HTMLTextAreaElement
  msgInput.value = message
  msgInput.addEventListener('input', () => {
    message = msgInput.value
    void refresh()
  })

  const copyControl = createCopyLinkControl()
  const copyButton = copyControl.querySelector('button')!
  const controls = el('div', { class: 'controls-row' }, [
    methodSet,
    presetBtn,
    clearBtn,
    el('label', { for: 'cover-msg', text: 'Broadcast message:' }),
    msgInput,
    copyControl,
  ])

  // --- results --------------------------------------------------------
  const coverStatus = el('div', { role: 'status', 'aria-label': 'Broadcast check summary' })
  const subscriberStatus = el('p', {
    role: 'status',
    class: 'visually-hidden',
    'aria-label': 'Selected subscriber result',
  })
  const coverDetails = el('div', { role: 'region', 'aria-label': 'Broadcast result details' })
  const coverReport = el('div', { role: 'region', 'aria-label': 'Broadcast check result' }, [coverStatus, coverDetails])
  const retryButton = el('button', { type: 'button', hidden: '', text: 'Retry broadcast' })
  retryButton.addEventListener('click', () => {
    msgInput.focus()
    void refresh()
  })
  const headerCol = el('div', {})
  const decodersCol = el('div', {})
  const columns = el('div', { class: 'cover-columns' }, [headerCol, decodersCol])

  const messageLimit = el('p', {
    class: 'panel-lead',
    id: 'cover-message-limit',
    text: `The broadcast accepts up to ${MAX_MESSAGE_UNITS} UTF-16 code units. A line break is stored as one LF; an emoji such as 🍎 uses two units.`,
  })
  mount.append(controls, messageLimit, tree.root, coverReport, retryButton, subscriberStatus, columns)

  mount.insertAdjacentHTML(
    'beforeend',
    `
    <details class="expert"><summary>Where the keys come from (and why receivers are stateless)</summary>
      <p>The center owns one 32-byte master seed. Complete-subtree keys are
      <code>HKDF-SHA-256(seed, "cs-node/i")</code>, one per tree node; subscriber <em>u</em> is handed the
      5 keys on its leaf-to-root path at setup. The subscriber uses those same setup keys for
      future broadcasts. Subset-difference keys come
      from a GGM construction: each internal node <em>i</em> has an initial label, walking to a child
      applies <code>HMAC-SHA-256(label, "left"/"right")</code>, and the key of S(i ∖ j) is
      <code>HMAC-SHA-256(label at j, "key")</code>. Subscriber <em>u</em> stores the 10 labels hanging
      off its path. It derives a wrapping key from those labels for a subset it belongs to.
      A separate full-set key serves the case with nobody revoked. Revocation changes which
      wrapping keys the <em>header</em> uses while the setup labels and keys stay in place.</p>
    </details>
    <details class="expert"><summary>Why the SD cover needs at most 2r−1 wraps</summary>
      <p>Start with the tree paths from the revoked subscribers to the root. At each merge, take two
      leaves of this reduced tree whose common ancestor is deepest. Add up to two subsets for the
      side branches between those leaves and their common ancestor. The common ancestor replaces both leaves,
      so later leaves of the reduced tree can be internal nodes of the original tree.</p>
      <p>For example, revoking #1, #2, and #5 first replaces #1 and #2 with node 8. The next merge uses
      node 8 and the leaf for #5. After the last merge, add one subset above the remaining node if it
      is below the root. For r ≥ 1, r−1 merges and that final step give at most 2(r−1)+1 = 2r−1 subsets,
      independent of N. See <a href="https://www.wisdom.weizmann.ac.il/~naor/PAPERS/2nl.pdf#page=11">Naor–Naor–Lotspiech §3.2, Finding the Cover and Lemma 3</a>. The
      complete-subtree method pays up to r·log₂(N/r) for 0 &lt; r &lt; N. With zero revoked,
      both cover methods use one full-set entry. With all N revoked, both headers are empty.
      The naive baseline wraps once per authorized receiver, for N−r entries.</p>
    </details>
    <details class="expert"><summary>What the wrapped-key byte count includes</summary>
      <p>Each header entry is a subset identifier plus AES-256-GCM(subset key, session key):
      12-byte IV + 32-byte encrypted key + 16-byte tag = 60 bytes. The table counts these wrap bytes
      and excludes subset identifiers, transport framing and the separately encrypted payload.
      A receiver with a usable entry checks the AES-GCM tags on the wrapped key and the payload. These
      checks cover the sealed objects under their keys. The cover header has no whole-header
      authentication check or sender signature. A receiver with no usable entry stops at the header scan.</p>
    </details>`,
  )

  async function refresh(): Promise<void> {
    const token = ++runToken
    ++detailToken
    lastBroadcast = null
    tree.setFocus(null)
    retryButton.hidden = true
    coverReport.className = ''
    clear(coverStatus)
    clear(subscriberStatus)
    clear(coverDetails)
    clear(headerCol)
    clear(decodersCol)
    copyButton.disabled = method === null || invalidScenario
    const messageTooLong = message.length > MAX_MESSAGE_UNITS
    const lengthError = `Shorten the message to ${MAX_MESSAGE_UNITS} units or fewer.`
    msgInput.setAttribute('aria-invalid', String(messageTooLong))
    if (method === null || invalidScenario) {
      tree.setState({ revoked, subsets: [] })
      const reasons = []
      if (method === null) {
        reasons.push('The link contains an unrecognized cover method. Choose Complete subtree (CS) or Subset difference (SD).')
      }
      if (invalidScenario) {
        reasons.push('The link contains an invalid subscriber number. Toggle a subscriber in the tree, choose Revoke #7 + #12, or choose Restore everyone.')
      }
      if (messageTooLong) reasons.push(lengthError)
      coverStatus.append(el('p', { text: [...reasons, 'No broadcast was computed.'].join(' ') }))
      return
    }
    scenarioSet({
      m: method,
      s: selected === null ? null : String(selected + 1),
      r: [...revoked].sort((a, b) => a - b).map((u) => String(u + 1)).join(',') || null,
    })
    const cs = csCover(revoked)
    const sd = sdCover(revoked)
    tree.setState({
      revoked,
      subsets: method === 'cs' ? cs.map((node) => ({ i: node, j: null })) : sd,
    })

    if (messageTooLong) {
      coverStatus.append(el('p', {
        text: `${lengthError} Nothing was sent.`,
      }))
      return
    }
    coverStatus.append(el('p', { text: 'Updating the broadcast…' }))

    const result = await encryptBroadcast(lab.master, method, revoked, message)
      .then(async (broadcast) => ({
        ...broadcast,
        reports: await Promise.all(lab.rings.map((ring) => subscriberDecrypt(ring, broadcast.bc))),
      }))
      .catch(() => {
        if (token === runToken) {
          coverStatus.textContent = 'The browser could not complete the broadcast check. Retry to check the same message and settings.'
          retryButton.hidden = false
        }
        return null
      })
    if (!result || token !== runToken) return
    const { bc, sessionKey, reports } = result
    lastBroadcast = bc
    lastSessionKey = sessionKey
    lastReports = reports

    const receiverResults = reports.map(report => assessCoverReadback(report, revoked.has(report.u), message))
    const matchedCount = receiverResults.filter(result =>
      result.result === 'authorized' || result.result === 'lockedOut',
    ).length
    const allMatched = matchedCount === reports.length

    clear(coverStatus)
    const r = revoked.size
    const naiveCount = N - r
    const active = method === 'cs' ? cs.length : sd.length
    const wrapLabel = `${active} wrapped ${active === 1 ? 'key' : 'keys'}`
    const comparison = active === naiveCount
      ? `${wrapLabel} — the same count as per-recipient wrapping`
      : `${wrapLabel} instead of ${naiveCount} per-recipient wraps`
    coverReport.className = allMatched ? 'verdict-card is-ok' : 'verdict-card is-alarm'
    coverStatus.append(
      resultLine(
        'Receiver check',
        allMatched ? 'ok' : 'alarm',
        `${matchedCount} of ${reports.length} receiver outcomes matched the access rule for this broadcast.`
          + (allMatched ? '' : ' Review the unexpected results below.'),
      ),
    )
    coverDetails.append(
      resultLine(
        'Cover computed',
        'neutral',
        method === 'cs'
          ? cs.map(describeCsNode).join('; ') || 'empty (everyone revoked)'
          : sd.map((s) => describeSdSubset(s.i, s.j)).join('; ') || 'empty (everyone revoked)',
      ),
      resultLine(
        'Key wraps per broadcast',
        'neutral',
        naiveCount === 0
          ? 'everyone is revoked — no subscriber has a usable key wrap for this broadcast'
          : `${comparison} — with ${r} revoked`,
      ),
      resultLine(
        'Setup keys reissued',
        'neutral',
        method === 'cs'
          ? '0 — authorized receivers already hold the applicable subtree key'
          : '0 — authorized receivers derive a subset wrapping key from setup labels or use the stored full-set key',
      ),
    )

    // header entries
    clear(headerCol)
    headerCol.append(el('h3', { text: `The broadcast header (${method === 'cs' ? 'complete subtree' : 'subset difference'})` }))
    const list = el('ul', { class: 'header-list' })
    bc.header.forEach((entry, idx) => {
      const desc =
        entry.subset.kind === 'cs'
          ? describeCsNode(entry.subset.node)
          : describeSdSubset(entry.subset.i, entry.subset.j)
      const li = el('li', {})
      li.append(
        `${idx + 1}. ${desc} · `,
        el('span', { class: 'hexchip', text: `wrap ${hexShort(entry.wrap.ct)} (${sealedSize(entry.wrap)} B)` }),
      )
      list.append(li)
    })
    if (bc.header.length === 0) list.append(el('li', { text: 'No entries. Every subscriber stops at the header scan for this broadcast.' }))
    headerCol.append(list)

    const table = el('table', { class: 'stat-table' })
    table.append(
      el('caption', { class: 'visually-hidden', text: 'Header entries required by each method for the current revocation set' }),
      el('thead', {}, [
        el('tr', {}, [
          el('th', { scope: 'col', text: 'Method' }),
          el('th', { scope: 'col', text: 'Header entries' }),
          el('th', { scope: 'col', text: 'Wrapped-key bytes' }),
        ]),
      ]),
      el('tbody', {}, [
        el('tr', {}, [el('th', { scope: 'row', text: 'Naive per-recipient' }), el('td', { class: 'num', id: 'stat-naive', text: String(naiveCount) }), el('td', { class: 'num', text: String(naiveCount * 60) })]),
        el('tr', {}, [el('th', { scope: 'row', text: 'Complete subtree' }), el('td', { class: 'num', id: 'stat-cs', text: String(cs.length) }), el('td', { class: 'num', text: String(cs.length * 60) })]),
        el('tr', {}, [el('th', { scope: 'row', text: 'Subset difference' }), el('td', { class: 'num', id: 'stat-sd', text: String(sd.length) }), el('td', { class: 'num', text: String(sd.length * 60) })]),
      ]),
    )
    headerCol.append(table)

    // decoder grid
    clear(decodersCol)
    decodersCol.append(
      el('h3', { text: 'All sixteen decoders vs. the real ciphertext' }),
      el('p', {
        class: 'panel-lead',
        text: 'Each cell shows the result of one subscriber’s header scan and any authenticated openings. Pick a subscriber for the step-by-step verdict.',
      }),
    )
    const grid = el('div', { class: 'subscriber-grid', role: 'group', 'aria-label': 'Subscriber broadcast results' })
    reports.forEach((rep, index) => {
      const access = receiverResults[index]
      const btn = el('button', {
        type: 'button',
        class: 'sub-cell',
        id: `sub-cell-${rep.u}`,
        'aria-controls': detailBox.id,
      })
      btn.classList.toggle('is-ok', access.result === 'authorized')
      btn.classList.toggle('is-locked', access.result === 'lockedOut')
      btn.append(
        el('span', { class: 'sub-ico', 'aria-hidden': 'true', text: access.icon }),
        el('span', { text: subLabel(rep.u) }),
      )
      btn.setAttribute('aria-label', `Subscriber ${rep.u + 1}: ${access.short}`)
      btn.addEventListener('click', () => {
        selected = rep.u
        void renderDetail()
      })
      grid.append(btn)
    })
    decodersCol.append(grid)
    decodersCol.append(detailBox)
    await renderDetail()
  }

  const detailBox = el('div', { role: 'region', 'aria-label': 'Selected subscriber details', id: 'sub-detail' })

  async function renderDetail(): Promise<void> {
    const token = ++detailToken
    clear(detailBox)
    clear(subscriberStatus)
    decodersCol.querySelectorAll('.sub-cell').forEach((button, index) => {
      button.setAttribute('aria-current', String(index === selected))
    })
    scenarioSet({ s: selected === null ? null : String(selected + 1) })
    if (selected === null || lastBroadcast === null) {
      tree.setFocus(null)
      detailBox.append(
        el('p', { class: 'panel-lead', text: 'Pick a subscriber above to see its one covering subset light up on the tree and its decryption traced step by step.' }),
      )
      return
    }
    const rep = lastReports[selected]
    const isRevoked = revoked.has(selected)

    // light this subscriber's membership chain up to its cover node
    if (rep.entryIndex !== null) {
      const subset = lastBroadcast.header[rep.entryIndex].subset
      const coverNode = subset.kind === 'cs' ? subset.node : subset.i
      const chain = pathToRoot(leafNode(selected))
      tree.setFocus(chain.slice(0, chain.indexOf(coverNode) + 1))
    } else {
      tree.setFocus(null)
    }

    const lines: HTMLElement[] = [el('h3', { text: `Subscriber ${subLabel(selected)} — what actually happened` })]
    let unexpectedUnwrap = false
    if (rep.entryIndex === null) {
      lines.push(
        resultLine('Header scan', 'neutral', `no usable entry among ${lastBroadcast.header.length}; normal processing stopped before AES-GCM`),
      )
      if (lastBroadcast.header.length > 0) {
        // Independently observe a wrong-key unwrap; the browser can refuse for more than one reason.
        const ownLeafKey = lab.rings[selected].cs.get(leafNode(selected))!
        const forced = await aesGcmOpen(ownLeafKey, lastBroadcast.header[0].wrap)
        if (token !== detailToken) return
        unexpectedUnwrap = forced !== null
        lines.push(
          resultLine(
            'AES-GCM, forced anyway',
            unexpectedUnwrap ? 'alarm' : 'neutral',
            unexpectedUnwrap
              ? 'the diagnostic unexpectedly returned bytes from the wrap. It stopped at the header.'
              : `tried ${subLabel(selected)}’s own key on header entry 1. The browser returned no bytes. A wrong key is expected to fail authentication, and a local crypto error can give the same result.`,
          ),
        )
      }
    } else {
      const subset = lastBroadcast.header[rep.entryIndex].subset
      const desc = subset.kind === 'cs' ? describeCsNode(subset.node) : describeSdSubset(subset.i, subset.j)
      const keysMatch =
        rep.sessionKey !== null && lastSessionKey !== null && bytesEq(rep.sessionKey, lastSessionKey)
      lines.push(
        resultLine(
          'Header scan',
          'neutral',
          `entry ${rep.entryIndex + 1} of ${lastBroadcast.header.length} — ${desc} — the ONE subset containing this leaf (lit on the tree above)`,
        ),
        resultLine('AES-GCM key unwrap', rep.unwrapOk ? 'ok' : 'alarm', rep.unwrapOk ? 'authenticated opening returned a session key' : 'opening returned no session key'),
      )
      if (rep.sessionKey !== null && lastSessionKey !== null) {
        lines.push(
          resultLine(
            'Both sides compared',
            keysMatch ? 'ok' : 'alarm',
            `subscriber unwrapped ${hexShort(rep.sessionKey)} · center generated ${hexShort(lastSessionKey)} — ${keysMatch ? 'byte-for-byte identical' : 'MISMATCH'}`,
          ),
        )
      }
      const payloadLine = resultLine(
        'AES-GCM payload',
        rep.opened ? 'ok' : rep.unwrapOk ? 'alarm' : 'neutral',
        rep.opened ? `opened: “${rep.plaintext}”` : rep.unwrapOk ? 'opening returned no plaintext' : 'skipped after key unwrap failed',
      )
      payloadLine.classList.add('cover-payload')
      lines.push(payloadLine)
    }
    const access = assessCoverReadback(rep, isRevoked, message)
    const accessMatches = !unexpectedUnwrap && (access.result === 'authorized' || access.result === 'lockedOut')
    lines.push(
      resultLine(
        'Access verdict for this broadcast',
        accessMatches ? 'ok' : 'alarm',
        unexpectedUnwrap
          ? 'UNEXPECTED UNWRAP — this result does not verify the intended access rule'
          : access.detail,
      ),
      resultLine('Setup fingerprint', 'neutral', `${lab.fingerprints[selected]} — saved when this subscriber’s key ring was created`),
    )
    detailBox.append(verdictCard(accessMatches ? 'ok' : 'alarm', lines))
    const outcome = unexpectedUnwrap ? 'unexpected key unwrap, access is unverified' : access.short
    subscriberStatus.textContent = `Subscriber ${subLabel(selected)}: ${outcome}.`
  }

  window.addEventListener('hashchange', () => {
    const settings = new URLSearchParams(location.hash.slice(1))
    if (!['m', 'r', 's'].some((key) => settings.has(key))) return
    const next = readCoverScenario(settings)
    method = next.method
    invalidScenario = next.invalid
    selected = next.selected
    revoked.clear()
    for (const subscriber of next.revoked) revoked.add(subscriber)
    for (const radio of methodSet.querySelectorAll<HTMLInputElement>('input')) {
      radio.checked = radio.value === method
    }
    scenarioSet({ m: settings.get('m'), r: settings.get('r'), s: settings.get('s') })
    void refresh()
  })

  await refresh()
}
