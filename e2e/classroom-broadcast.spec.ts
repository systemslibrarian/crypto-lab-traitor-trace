import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('the group messaging comparison scopes stateless reception to this exercise', async ({ page }) => {
  await page.goto('.')
  const comparison = page.locator('section[aria-labelledby="h-nongoals"]')
  await expect(comparison).toContainText('In this subset-cover exercise, receivers keep their setup keys')
  await expect(comparison).toContainText('can open a new authorized broadcast even if they missed earlier broadcasts')
  await expect(comparison).toContainText('MLS members process group updates and advance their shared state across epochs')
  const { violations } = await new AxeBuilder({ page })
    .include('section[aria-labelledby="h-nongoals"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
})

test('a local baseline error supports retrying the same revocation setting', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto('.')
  const baseline = page.locator('#naive-app')
  const toggle = baseline.locator('#naive-revoke')
  const status = baseline.locator('[aria-live]')
  await expect(status).toContainText('16 header entries')
  await expect(page.locator('#cover-app .header-list')).toBeVisible()
  await page.evaluate(() => {
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    crypto.subtle.encrypt = async () => {
      crypto.subtle.encrypt = encrypt
      throw new DOMException('Classroom encryption failure', 'OperationError')
    }
  })
  await toggle.press('Enter')
  await expect(status).toContainText('could not complete this comparison')
  await expect(status).toHaveAttribute('role', 'status')
  await expect(status).not.toContainText('Updating the comparison')
  await expect(baseline.locator('.entry-stack')).toHaveCount(0)
  await expect(toggle).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).include('#naive-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
  const retry = baseline.getByRole('button', { name: 'Retry comparison' })
  await retry.press('Enter')
  await expect(status).toContainText('15 header entries')
  await expect(baseline).toContainText('15 entries, 900 wrapped-key bytes')
  await expect(baseline).toContainText('15 subscriber wraps (900 wrapped-key bytes)')
  await expect(toggle).toHaveText('Restore subscriber #7')
  await expect(toggle).toBeFocused()
  await expect(retry).toHaveCount(0)
  await toggle.press('Enter')
  await expect(status).toContainText('16 header entries')
  expect(errors).toEqual([])
})

test('an initial baseline error leaves the independent cover lesson usable', async ({ page }) => {
  await page.addInitScript(() => {
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    crypto.subtle.encrypt = async () => {
      crypto.subtle.encrypt = encrypt
      throw new DOMException('Classroom encryption failure', 'OperationError')
    }
  })
  await page.goto('.')
  await expect(page.locator('#naive-app [aria-live]')).toContainText('could not complete this comparison')
  const cover = page.locator('#cover-app')
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).click()
  await expect(cover.locator('#stat-cs')).toHaveText('6')
  await expect(cover.locator('#stat-sd')).toHaveText('2')
})

test('the cover summary reports an unexpected receiver outcome and clears it on retry', async ({ page }) => {
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const status = cover.getByRole('status', { name: 'Broadcast check summary', exact: true })
  const message = cover.getByRole('textbox', { name: 'Broadcast message:' })
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).press('Enter')
  await expect(status).toContainText('16 of 16 receiver outcomes matched')
  await page.evaluate(() => {
    const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
    crypto.subtle.decrypt = async () => {
      crypto.subtle.decrypt = decrypt
      throw new DOMException('Classroom decryption failure', 'OperationError')
    }
  })
  await message.fill('Classroom broadcast with one unavailable opening')
  await expect(status).toContainText('15 of 16 receiver outcomes matched')
  await expect(status).toContainText('Review the unexpected results below.')
  await expect(cover.getByRole('region', { name: 'Broadcast result details', exact: true }).locator('.verdict-card')).toHaveClass(/is-alarm/)
  await expect(cover.getByRole('button', { name: /authorized, opening returned no plaintext/ })).toHaveCount(1)
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
  await message.fill('A fresh classroom broadcast')
  await expect(status).toContainText('16 of 16 receiver outcomes matched')
  await expect(status).not.toContainText('Review the unexpected results below.')
})

test('a copied classroom settings link restores the cover without carrying message text', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => sessionStorage.setItem('copied-settings', value) },
    })
  })
  await page.goto('.?visitor=classroom-only#note=private-draft')
  const cover = page.locator('#cover-app')
  const input = cover.getByLabel('Broadcast message:')
  const initial = await input.inputValue()
  await cover.getByRole('radio', { name: 'Complete subtree (CS)' }).check()
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).click()
  await input.fill('Private classroom sample 🍎')
  await expect(cover.locator('#stat-cs')).toHaveText('6')
  await cover.getByRole('button', { name: 'Copy scenario link' }).click()
  await expect(cover.locator('.copy-status')).toContainText('broadcast text and session keys stay in this tab')
  const copied = await page.evaluate(() => sessionStorage.getItem('copied-settings'))
  expect(copied).not.toBeNull()
  const link = new URL(copied!)
  const settings = new URLSearchParams(link.hash.slice(1))
  expect(settings.get('m')).toBe('cs')
  expect(settings.get('r')).toBe('7,12')
  expect(settings.has('note')).toBe(false)
  expect(link.search).toBe('')
  expect(decodeURIComponent(link.hash)).not.toContain('Private classroom sample')
  const reopened = await page.context().newPage()
  await reopened.goto(copied!)
  const restored = reopened.locator('#cover-app')
  await expect(restored.getByRole('radio', { name: 'Complete subtree (CS)' })).toBeChecked()
  await expect(restored.locator('#stat-cs')).toHaveText('6')
  await expect(restored.getByLabel('Broadcast message:')).toHaveValue(initial)
})

test('a change to shareable settings retires an earlier copy confirmation', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => sessionStorage.setItem('copied-settings', value) },
    })
  })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const copy = cover.getByRole('button', { name: 'Copy scenario link' })
  const status = cover.locator('.copy-status')
  const copiedRevocations = () => page.evaluate(() => {
    const copied = new URL(sessionStorage.getItem('copied-settings')!)
    return new URLSearchParams(copied.hash.slice(1)).get('r')
  })

  await expect(cover.locator('#stat-naive')).toHaveText('16')
  await copy.press('Enter')
  await expect(status).toContainText('broadcast text and session keys stay in this tab')
  expect(await copiedRevocations()).toBeNull()

  await cover.getByRole('textbox', { name: 'Broadcast message:' }).fill('Local classroom message')
  await expect(status).toContainText('broadcast text and session keys stay in this tab')
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).press('Enter')
  await expect(status).toContainText('Copy again for the current settings.')
  await expect(status).toHaveAttribute('role', 'status')
  expect(await copiedRevocations()).toBeNull()
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])

  await copy.press('Enter')
  await expect(status).toContainText('broadcast text and session keys stay in this tab')
  expect(await copiedRevocations()).toBe('7,12')
  await expect(copy).toBeFocused()
})

test('a pending scenario copy cannot be overtaken by another clipboard write', async ({ page }) => {
  await page.addInitScript(() => {
    let writes = 0
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        async writeText(value: string) {
          const attempt = ++writes
          sessionStorage.setItem('scenario-write-count', String(attempt))
          if (attempt === 1) {
            await new Promise<void>(resolve => {
              window.addEventListener('finish-scenario-copy', () => resolve(), { once: true })
            })
          }
          sessionStorage.setItem('copied-settings', value)
        },
      },
    })
  })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const copy = cover.getByRole('button', { name: 'Copy scenario link' })
  const status = cover.locator('.copy-status')
  const read = (key: string) => page.evaluate(name => sessionStorage.getItem(name), key)
  const revocations = (link: string) => new URLSearchParams(new URL(link).hash.slice(1)).get('r')

  await copy.press('Enter')
  await expect(status).toContainText('Copying settings')
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).press('Enter')
  await expect(cover.locator('#stat-naive')).toHaveText('14')
  await copy.press('Enter')
  expect(await read('scenario-write-count')).toBe('1')
  await expect(copy).toHaveAttribute('aria-disabled', 'true')
  await expect(copy).toBeFocused()
  await page.evaluate(() => window.dispatchEvent(new Event('finish-scenario-copy')))
  await expect(status).toContainText('Copy again for the current settings')
  expect(revocations((await read('copied-settings'))!)).toBeNull()
  await expect(copy).toBeEnabled()
  await copy.press('Enter')
  await expect(status).toContainText('settings copied')
  expect(await read('scenario-write-count')).toBe('2')
  expect(revocations((await read('copied-settings'))!)).toBe('7,12')
  await expect(copy).toBeFocused()
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
})

test('a scenario link restores an explicitly empty decoder selection', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (value: string) => sessionStorage.setItem('empty-decoder-settings', value) },
    })
  })
  await page.goto('.')
  const trace = page.locator('#trace-app')
  const selections = trace.getByRole('checkbox')
  await expect(selections.and(page.locator(':checked'))).toHaveCount(1)
  await trace.locator('#traitor-11').uncheck()
  await trace.getByRole('button', { name: 'Build the pirate decoder' }).click()
  await expect(trace).toContainText('nothing to trace')
  await expect(trace.getByRole('button', { name: 'Run the trace' })).toBeDisabled()

  await page.getByRole('button', { name: 'Copy scenario link' }).click()
  await expect(page.locator('.copy-status')).toContainText('settings copied')
  const copied = await page.evaluate(() => sessionStorage.getItem('empty-decoder-settings'))
  expect(copied).not.toBeNull()
  expect(new URLSearchParams(new URL(copied!).hash.slice(1)).get('t')).toBe('none')
  const reopened = await page.context().newPage()
  await reopened.goto(copied!)
  const restoredTrace = reopened.locator('#trace-app')
  const restoredSelections = restoredTrace.getByRole('checkbox')
  await expect(restoredSelections).toHaveCount(16)
  await expect(restoredSelections.and(reopened.locator(':checked'))).toHaveCount(0)
  await expect(restoredTrace.getByRole('button', { name: 'Run the trace' })).toBeDisabled()
})

test('clipboard refusal offers a clean scenario link for the current cover', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => { throw new DOMException('Denied', 'NotAllowedError') } },
    })
  })
  await page.goto('.?visitor=classroom-only#r=7,12&note=private-draft')
  const cover = page.locator('#cover-app')
  const copy = cover.getByRole('button', { name: 'Copy scenario link' })
  await copy.press('Enter')
  await expect(copy).toBeFocused()
  await expect(cover.locator('.copy-status')).toContainText('Clipboard copy failed')
  const fallback = cover.getByRole('link', { name: 'Scenario settings link' })
  await expect(fallback).toBeVisible()
  const url = new URL((await fallback.getAttribute('href'))!)
  expect(url.search).toBe('')
  expect(new URLSearchParams(url.hash.slice(1)).get('r')).toBe('7,12')
  expect(new URLSearchParams(url.hash.slice(1)).has('note')).toBe(false)
  await cover.getByRole('radio', { name: 'Complete subtree (CS)' }).check()
  await cover.getByRole('button', { name: 'Restore everyone' }).click()
  const updatedUrl = new URL((await fallback.getAttribute('href'))!)
  const settings = new URLSearchParams(updatedUrl.hash.slice(1))
  expect(settings.get('m')).toBe('cs')
  expect(settings.has('r')).toBe(false)
  expect(settings.has('note')).toBe(false)
  expect(updatedUrl.search).toBe('')
  const { violations } = await new AxeBuilder({ page }).include('#cover-app .controls-row')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('rapid revoke and restore show one result for the current choice', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 850 })
  await page.goto('.')
  const revocationScope = page.locator('[aria-labelledby=h-collusion] .panel-lead')
  await expect(revocationScope).toContainText('For a new broadcast, the cover excludes revoked recipients.')
  await expect(revocationScope).toContainText('that could open it before revocation.')
  const panel = page.locator('#naive-app')
  const toggle = panel.locator('#naive-revoke')
  const shared = panel.locator('.naive-card').first()
  const individual = panel.locator('.naive-card').last()
  await expect(individual).toContainText('16 entries, 960 wrapped-key bytes')
  await expect(shared).toContainText('Each view generates an independent example')
  await expect(shared.locator('.entry-bar').first()).toContainText('60 wrapped-key bytes')
  await expect(panel.locator('[aria-live]')).toContainText('The number of wraps depends on the revocation pattern.')
  const transition = await toggle.evaluate((button: HTMLButtonElement) => {
    button.focus()
    button.click()
    button.click()
    return document.querySelector('#naive-app [aria-live]')?.textContent
  })
  expect(transition).toBe('Updating the comparison…')
  await expect(toggle).toBeFocused()
  await expect(shared.locator('.entry-bar')).toHaveCount(1)
  await expect(individual.locator('.entry-bar')).toHaveCount(16)
  await expect(individual).toContainText('16 entries, 960 wrapped-key bytes')
  await expect(panel).not.toContainText('900 wrapped-key bytes')
  await toggle.press('Enter')
  await expect(shared).toContainText('15 subscriber wraps (900 wrapped-key bytes)')
  await expect(panel.locator('[aria-live]')).toContainText('1 broadcast wrap, plus 15 one-time replacement-key wraps')
  await expect(individual).toContainText('15 entries, 900 wrapped-key bytes')
  const { violations } = await new AxeBuilder({ page })
    .include('#naive-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(violations).toEqual([])
})

test('the cover preserves exact text and labels counts at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const detail = cover.locator('#sub-detail')
  const message = '\uFEFFé\n  Beat two '
  const input = cover.getByLabel('Broadcast message:')
  await cover.getByText('What the wrapped-key byte count includes', { exact: true }).click()
  await expect(cover.locator('.expert').filter({ hasText: 'What the wrapped-key byte count includes' }))
    .toContainText('no whole-header authentication check or sender signature')
  await cover.getByText('What the wrapped-key byte count includes', { exact: true }).click()
  await expect(cover.locator('#stat-cs')).toHaveText('1')
  await expect(cover.locator('#stat-sd')).toHaveText('1')
  await expect(cover.locator('#stat-naive')).toHaveText('16')
  await expect(cover.getByRole('columnheader', { name: 'Wrapped-key bytes' })).toBeVisible()
  await cover.getByText('Where the keys come from (and why receivers are stateless)', { exact: true }).click()
  await expect(cover).toContainText('uses those same setup keys for future broadcasts')
  const results = cover.getByRole('group', { name: 'Subscriber broadcast results' })
  const first = results.locator('#sub-cell-0')
  const second = results.locator('#sub-cell-1')
  await first.press('Enter')
  await expect(first).toBeFocused()
  await expect(first).toHaveAttribute('aria-controls', 'sub-detail')
  await expect(first).toHaveAttribute('aria-current', 'true')
  await second.press('Space')
  await expect(second).toBeFocused()
  await expect(second).toHaveAttribute('aria-current', 'true')
  await expect(first).toHaveAttribute('aria-current', 'false')
  await expect(results.locator('[aria-current="true"]')).toHaveCount(1)
  await expect(detail).toContainText('Subscriber #2')
  await expect(detail).not.toHaveAttribute('role', 'status')
  await expect(detail).not.toHaveAttribute('aria-live', 'polite')
  const subscriberStatus = cover.getByRole('status', { name: 'Selected subscriber result' })
  await expect(subscriberStatus).toHaveText('Subscriber #2: decrypted the broadcast.')
  await first.press('Enter')
  await input.fill(message)
  await expect(input).toHaveValue(message)
  await input.press('Tab')
  await expect.poll(() => detail.textContent()).toContain(`opened: “${message}”`)
  await expect(detail.locator('.cover-payload .status-ok')).toHaveCSS('white-space', 'pre-wrap')
  await expect(subscriberStatus).toHaveText('Subscriber #1: decrypted the broadcast.')
  await expect(subscriberStatus).not.toContainText('Beat two')
  await expect(first).toHaveAttribute('aria-current', 'true')
  await input.fill('')
  await input.press('Tab')
  await expect(detail).toContainText('opened: “”')
  await expect(detail).toContainText('saved when this subscriber’s key ring was created')
  // Report WHAT overflows, not just that something did. This assertion used to
  // print "Expected: 320, Received: 321" and nothing else, which named no
  // element to fix -- and it only ever ran on chromium, where it passes.
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(321)
  const reflow = await page.evaluate(() => {
    const limit = window.innerWidth
    const offenders: string[] = []
    for (const el of Array.from(document.querySelectorAll('*'))) {
      const box = el.getBoundingClientRect()
      if (box.width === 0 || box.right <= limit + 0.01) continue
      // A diagram inside its own horizontal scroller is allowed to be wider.
      let ancestor = el.parentElement
      let scrolls = false
      while (ancestor) {
        const style = getComputedStyle(ancestor)
        if (style.overflowX === 'auto' || style.overflowX === 'scroll') {
          scrolls = true
          break
        }
        ancestor = ancestor.parentElement
      }
      if (scrolls) continue
      const name =
        el.tagName.toLowerCase() +
        (el.id ? `#${el.id}` : '') +
        (typeof el.className === 'string' && el.className.trim()
          ? `.${el.className.trim().split(/\s+/).join('.')}`
          : '')
      offenders.push(`${name} right=${box.right.toFixed(2)}`)
    }
    const html = document.documentElement
    return {
      scrollWidth: html.scrollWidth,
      clientWidth: html.clientWidth,
      innerWidth: window.innerWidth,
      offenders: offenders.slice(0, 8),
    }
  })
  expect(
    reflow.scrollWidth,
    `the document scrolls sideways at 320px (clientWidth ${reflow.clientWidth}, innerWidth ${reflow.innerWidth}); outside any scroll container the widest are: ${reflow.offenders.join(' | ') || '(none)'}`,
  ).toBe(320)
  const scan = await new AxeBuilder({ page })
    .include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze()
  expect(scan.violations).toEqual([])
})

test('editing retires old plaintext before the field loses focus', async ({ page }) => {
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const detail = cover.locator('#sub-detail')
  const input = cover.getByLabel('Broadcast message:')
  await cover.locator('#sub-cell-0').click()
  await input.fill('First classroom notice')
  await expect(detail).toContainText('opened: “First classroom notice”')
  const immediate = await input.evaluate((element) => {
    const field = element as HTMLInputElement
    field.focus()
    field.value = 'Second classroom notice'
    field.dispatchEvent(new Event('input', { bubbles: true }))
    return {
      detail: document.querySelector('#sub-detail')?.textContent ?? '',
      status: document.querySelector('[aria-label="Selected subscriber result"]')?.textContent ?? '',
    }
  })
  expect(immediate.detail).not.toContain('First classroom notice')
  expect(immediate.status).toBe('')
  await expect(input).toBeFocused()
  await input.fill('Final classroom notice')
  await expect(detail).toContainText('opened: “Final classroom notice”')
  await expect(detail).not.toContainText('Second classroom notice')
  await expect(cover.getByRole('status', { name: 'Selected subscriber result' }))
    .toHaveText('Subscriber #1: decrypted the broadcast.')
  await expect(input).toBeFocused()
})

test('an over-limit message is preserved and no shortened message is sent', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const input = cover.getByLabel('Broadcast message:')
  await cover.locator('#sub-cell-0').click()
  await expect(cover.locator('#sub-detail')).toContainText('opened:')
  const atLimit = 'a'.repeat(118) + '🍎'
  await input.fill(atLimit + 'b')
  await expect(input).toHaveValue(atLimit + 'b')
  await expect(input).toHaveAttribute('aria-invalid', 'true')
  await expect(cover.getByText('Nothing was sent')).toBeVisible()
  await expect(cover.locator('#sub-detail')).toHaveCount(0)
  await expect(input).toBeFocused()
  const scan = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(scan.violations).toEqual([])
  await input.fill(atLimit)
  await expect(input).not.toHaveAttribute('aria-invalid', 'true')
  await expect(cover.locator('#sub-detail')).toContainText(`opened: “${atLimit}”`)
})

test('a local broadcast error can retry the exact same classroom draft', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const error = cover.getByRole('status').filter({ hasText: 'could not complete the broadcast check' })
  const input = cover.getByRole('textbox', { name: 'Broadcast message:' })
  const retry = cover.getByRole('button', { name: 'Retry broadcast' })
  await cover.locator('#sub-cell-0').click()
  await expect(cover.locator('#sub-detail')).toContainText('AUTHORIZED')

  const draft = 'garden 🌱\nsecond line'
  await page.evaluate((message) => {
    const encrypt = crypto.subtle.encrypt.bind(crypto.subtle)
    crypto.subtle.encrypt = async (algorithm, key, data) => {
      if (new TextDecoder().decode(data) !== message) return encrypt(algorithm, key, data)
      crypto.subtle.encrypt = encrypt
      throw new DOMException('Classroom encryption failure', 'OperationError')
    }
  }, draft)
  await input.evaluate((field: HTMLTextAreaElement, message) => {
    field.value = message
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }, draft)
  await expect(error).toBeVisible()
  await expect(cover.locator('.header-list')).toHaveCount(0)
  await expect(cover.locator('#sub-detail')).toHaveCount(0)
  const scan = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])

  await retry.press('Enter')
  await expect(input).toBeFocused()
  await expect(input).toHaveValue(draft)
  await expect(retry).toBeHidden()
  await expect(cover.locator('.cover-payload')).toContainText(`opened: “${draft}”`)
  await expect(cover).toContainText('16 of 16 receiver outcomes matched')

  await input.fill('garden 🌱')
  await cover.locator('#sub-cell-0').click()
  await expect(cover.locator('#sub-detail')).toContainText('opened: “garden 🌱”')
})

test('a usable entry and a local opening failure do not establish an access verdict', async ({ page }) => {
  await page.setViewportSize({ width: 380, height: 845 })
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const input = cover.getByRole('textbox', { name: 'Broadcast message:' })
  const first = cover.locator('#sub-cell-0')
  const detail = cover.locator('#sub-detail')
  await first.press('Enter')
  await expect(detail).toContainText('AUTHORIZED —')
  await page.evaluate(() => {
    const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
    crypto.subtle.decrypt = async () => { throw new DOMException('Local classroom failure', 'OperationError') }
    window.addEventListener('restore-classroom-decrypt', () => { crypto.subtle.decrypt = decrypt }, { once: true })
  })
  await input.fill('a fresh classroom message')
  await first.press('Enter')
  await expect(first).toHaveAccessibleName('Subscriber 1: authorized, opening returned no plaintext')
  await expect(first).not.toHaveClass(/is-ok|is-locked/)
  await expect(detail).toContainText('OPENING FAILED')
  await expect(detail).toContainText('The cause is unresolved.')
  await expect(detail).not.toContainText('LOCKED OUT')
  await page.evaluate(() => { window.dispatchEvent(new Event('restore-classroom-decrypt')) })
  await input.fill('')
  await expect(detail).toContainText('AUTHORIZED —')
  await expect(detail).toContainText('opened: “”')
  const scan = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])
})

test('a failed extra unwrap reports only what the browser returned', async ({ page }) => {
  await page.goto('./#m=sd&r=7,12')
  const cover = page.locator('#cover-app')
  await expect(cover.locator('#stat-sd')).toHaveText('2')
  await cover.locator('#sub-cell-6').click()
  const detail = cover.locator('#sub-detail')
  await expect(detail).toContainText('normal processing stopped before AES-GCM')
  await expect(detail).toContainText('The browser returned no bytes.')
  await expect(detail).toContainText('a local crypto error can give the same result')
  await expect(detail).toContainText('LOCKED OUT')
  await cover.locator('#sub-cell-0').click()
  await expect(detail).toContainText('AUTHORIZED')
  await expect(detail).not.toContainText('The browser returned no bytes.')
})

test('an unexpected extra unwrap suppresses the access pass', async ({ page }) => {
  await page.goto('./#m=sd&r=7,12')
  const cover = page.locator('#cover-app')
  await expect(cover.locator('#stat-sd')).toHaveText('2')
  // A fixture for the diagnostic display only. No ciphertext is altered.
  await page.evaluate(() => {
    const decrypt = crypto.subtle.decrypt.bind(crypto.subtle)
    crypto.subtle.decrypt = async () => {
      crypto.subtle.decrypt = decrypt
      return new Uint8Array([1, 2, 3]).buffer
    }
  })
  await cover.locator('#sub-cell-6').click()
  const detail = cover.locator('#sub-detail')
  await expect(detail).toContainText('UNEXPECTED UNWRAP')
  await expect(detail).toContainText('It stopped at the header.')
  await expect(detail).not.toContainText('LOCKED OUT')
  await expect(detail).not.toContainText('opened: “')
})

test('a same-tab link replaces the cover and an empty cover stops at the header scan', async ({ page }) => {
  await page.goto('./#m=cs')
  const cover = page.locator('#cover-app')
  const message = cover.getByLabel('Broadcast message:')
  await message.fill('Same-tab classroom draft 🍎')
  await expect(cover.locator('#stat-naive')).toHaveText('16')
  await page.goto('./#m=sd&r=1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16&s=1')
  await expect(cover.getByRole('radio', { name: 'Subset difference (SD)' })).toBeChecked()
  await expect(message).toHaveValue('Same-tab classroom draft 🍎')
  await expect(cover.locator('#stat-cs')).toHaveText('0')
  await expect(cover.locator('#stat-sd')).toHaveText('0')
  await expect(cover.locator('#stat-naive')).toHaveText('0')
  const detail = cover.locator('#sub-detail')
  await expect(cover.getByText('Key wraps per broadcast', { exact: true })).toBeVisible()
  await expect(cover).toContainText('no subscriber has a usable key wrap for this broadcast')
  await expect(detail).toContainText('no usable entry among 0; normal processing stopped before AES-GCM')
  await expect(detail).toContainText('Access verdict for this broadcast')
  await expect(detail).toContainText('LOCKED OUT')
  await expect(detail).not.toContainText('AES-GCM, forced anyway')

  await page.goto('./#m=unknown&r=7')
  await expect(cover).toContainText('No broadcast was computed')
  await expect(cover.locator('.header-list')).toHaveCount(0)
  await expect(cover.getByRole('button', { name: 'Copy scenario link' })).toBeDisabled()
  await page.goto('./#m=cs')
  await expect(cover.locator('#stat-naive')).toHaveText('16')
  await expect(message).toHaveValue('Same-tab classroom draft 🍎')
})

test('the sticky top bar never covers a control scrolled into view', async ({ page }) => {
  // The shared bar is `position: sticky; top: 0` and 63.4px tall at this width,
  // and nothing reserved room for it. Measured in WebKit at 320px: tabbing out
  // of the broadcast input left `#cover-preset` at top 19.9px behind a bar
  // occupying 0-63.4px, where a tap reaches the bar's own brand link instead.
  // axe did flag it, but only as one half of an `any` pair with target
  // spacing — so the spacing fix alone would have hidden a regression here.
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('.')
  for (const sel of ['#naive-revoke', '#cover-preset', '#build-decoder', '#pool-revoked']) {
    const control = page.locator(sel)
    await expect(control).toBeVisible()
    await control.evaluate((el) => el.scrollIntoView())
    const gap = await page.evaluate((s) => {
      const bar = document.querySelector('.cl-topbar')!.getBoundingClientRect()
      const r = document.querySelector(s)!.getBoundingClientRect()
      return Math.round((r.top - bar.bottom) * 10) / 10
    }, sel)
    expect(gap, `${sel} is ${gap}px from the bottom of the sticky bar`).toBeGreaterThanOrEqual(0)
  }
})

test('no narrow grid lets its tracks outgrow their own container', async ({ page }) => {
  // A `1fr` track floors at its item's min-content width, so a grid of
  // checkbox labels is sized by platform font metrics: at 320px the decoder
  // builder's four tracks measured 62.9px each on the review machine but
  // 69.3px on the CI runner's firefox, which put the fourth column's right
  // edge at 321.27px and scrolled the document sideways. The reflow check in
  // the test above only catches that where the fonts are wide enough; this one
  // catches the shape itself, on any platform.
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('.')
  for (const sel of ['.trait-checks', '.subscriber-grid']) {
    const grid = page.locator(sel)
    await expect(grid).toBeVisible()
    const fit = await page.evaluate((s) => {
      const node = document.querySelector(s)!
      const items = Array.from(node.children)
      const box = node.getBoundingClientRect()
      return {
        boxRight: Math.round(box.right * 100) / 100,
        maxItemRight: Math.round(Math.max(...items.map((i) => i.getBoundingClientRect().right)) * 100) / 100,
        columns: getComputedStyle(node).gridTemplateColumns,
      }
    }, sel)
    expect(
      fit.maxItemRight,
      `${sel} items reach ${fit.maxItemRight} past a container ending at ${fit.boxRight} (tracks ${fit.columns})`,
    ).toBeLessThanOrEqual(fit.boxRight + 0.5)
  }
})

test('a changed cover retires the previous membership highlight immediately', async ({ page }) => {
  await page.goto('.')
  const cover = page.locator('#cover-app')
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).click()
  await expect(cover.locator('#stat-sd')).toHaveText('2')
  await cover.locator('#sub-cell-0').press('Enter')
  await expect(cover.locator('#sub-detail')).toContainText('AUTHORIZED')
  await expect(cover.locator('.tree-svg .hot').first()).toBeVisible()

  const transition = await cover.locator('#method-cs').evaluate((radio: HTMLInputElement) => {
    const panel = radio.closest('#cover-app')!
    radio.click()
    return {
      pending: panel.textContent?.includes('Updating the broadcast…'),
      selectedPath: panel.querySelectorAll('.tree-svg .hot, .leaf-btn.hot').length,
      oldVerdict: panel.textContent?.includes('AUTHORIZED'),
    }
  })
  expect(transition).toEqual({ pending: true, selectedPath: 0, oldVerdict: false })

  await expect(cover.locator('#stat-cs')).toHaveText('6')
  await expect(cover.locator('#sub-detail')).toContainText('AUTHORIZED')
  await expect(cover.locator('.tree-svg .hot').first()).toBeVisible()
})

test('an alternating cover reports when wrapping has no savings', async ({ page }) => {
  await page.goto('./#m=cs&r=2,4,6,8,10,12,14,16')
  await expect(page.locator('#stat-naive')).toHaveText('8')
  await expect(page.locator('#stat-cs')).toHaveText('8')
  await expect(page.getByText('8 wrapped keys — the same count as per-recipient wrapping — with 8 revoked')).toBeVisible()
  const receiverStatus = page.locator('#cover-app').getByRole('status').filter({ hasText: 'Receiver check' })
  await expect(receiverStatus).toContainText('16 of 16 receiver outcomes matched the access rule')
  await expect(receiverStatus).not.toContainText(/Cover computed|Setup keys reissued/)
  await expect(page.getByText('Setup keys reissued', { exact: true })).toBeVisible()
  const stats = page.getByRole('table', { name: 'Header entries required by each method for the current revocation set' })
  await expect(stats.getByRole('row', { name: 'Complete subtree 8 480' })).toBeVisible()
  await expect(stats.getByRole('row', { name: 'Naive per-recipient 8 480' })).toBeVisible()

  await page.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).click()
  await expect(page.locator('#stat-cs')).toHaveText('6')
  await expect(page.getByText('6 wrapped keys instead of 14 per-recipient wraps — with 2 revoked')).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('a decoded message mismatch does not earn an access pass', async ({ page }) => {
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const detail = cover.locator('#sub-detail')
  const input = cover.getByLabel('Broadcast message:')
  await cover.locator('#sub-cell-0').click()
  const original = 'Ordinary classroom message'
  await input.fill(original)
  await expect(detail).toContainText('AUTHORIZED')
  await expect(detail).toContainText(`opened: “${original}”`)

  // Substitute decoded presentation text only; the WebCrypto operations are intact.
  await page.evaluate(() => {
    const decode = TextDecoder.prototype.decode
    TextDecoder.prototype.decode = function (...args) {
      const text = decode.apply(this, args)
      return text === 'Second classroom message' ? 'Different displayed message' : text
    }
  })
  await input.fill('Second classroom message')
  await expect(detail).toContainText('Different displayed message')
  await expect(detail).toContainText('MESSAGE MISMATCH')
  await expect(detail).not.toContainText('AUTHORIZED —')
  await expect(cover.locator('#sub-cell-0')).toHaveAccessibleName('Subscriber 1: opened a message that differs from the sent text')
  const scan = await new AxeBuilder({ page }).include('#sub-detail')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])
})

test('subset difference merges leaves of the reduced tree', async ({ page }) => {
  await page.goto('.#r=1,2,5')
  const cover = page.locator('#cover-app')
  await expect(cover.locator('#stat-sd')).toHaveText('3')
  await expect(cover.locator('#stat-cs')).toHaveText('4')
  await expect(cover.locator('#stat-naive')).toHaveText('13')

  const entries = cover.locator('.header-list li')
  await expect(entries).toHaveCount(3)
  await expect(entries.nth(0)).toContainText('S(4 ∖ 8)')
  await expect(entries.nth(1)).toContainText('S(5 ∖ 20)')
  await expect(entries.nth(2)).toContainText('S(1 ∖ 2)')

  const explanation = cover.locator('details').filter({
    hasText: 'Why the SD cover needs at most 2r−1 wraps',
  })
  await cover.getByText('Why the SD cover needs at most 2r−1 wraps', { exact: true }).press('Enter')
  await expect(explanation).toHaveAttribute('open', '')
  await expect(explanation).toContainText('The common ancestor replaces both leaves')
  await expect(explanation).toContainText('leaves of the reduced tree can be internal nodes of the original tree')
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})

test('a malformed cover link waits for an explicit classroom setting', async ({ page }) => {
  await page.goto('.#m=cs&r=7oops,12&s=3abc')
  const cover = page.locator('#cover-app')
  await expect(cover.getByText(/invalid subscriber number/)).toContainText('No broadcast was computed')
  await expect(cover.locator('.header-list')).toHaveCount(0)
  await expect(cover.getByRole('button', { name: 'Copy scenario link' })).toBeDisabled()
  await cover.getByRole('button', { name: 'Revoke #7 + #12', exact: true }).press('Enter')
  await expect(cover.locator('#stat-cs')).toHaveText('6')
  await expect(cover.locator('#stat-sd')).toHaveText('2')
  await expect(cover.getByRole('button', { name: 'Copy scenario link' })).toBeEnabled()
})

test('an unknown cover method waits for an explicit method choice', async ({ page }) => {
  await page.goto('.#m=css&r=7,12')
  const cover = page.locator('#cover-app')
  const sd = cover.getByRole('radio', { name: 'Subset difference (SD)' })
  const cs = cover.getByRole('radio', { name: 'Complete subtree (CS)' })
  const copy = cover.getByRole('button', { name: 'Copy scenario link' })
  await expect(cover.getByRole('status').filter({ hasText: 'unrecognized cover method' }))
    .toContainText('No broadcast was computed')
  await expect(sd).not.toBeChecked()
  await expect(cs).not.toBeChecked()
  await expect(cover.locator('.header-list')).toHaveCount(0)
  await expect(copy).toBeDisabled()
  await expect(page).toHaveURL(/#m=css&/)
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])

  await cs.press('Space')
  await expect(cs).toBeFocused()
  await expect(cover.getByRole('heading', { name: 'The broadcast header (complete subtree)' })).toBeVisible()
  await expect(cover.locator('.header-list li')).toHaveCount(6)
  await expect(cover.getByRole('button', { name: 'Subscriber 7: revoked, locked out' })).toBeVisible()
  await expect(copy).toBeEnabled()
  await expect(page).toHaveURL(/#m=cs&/)
})
