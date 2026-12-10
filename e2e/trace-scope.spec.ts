import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

test('tracing scope names the eligible credential and the published model conditions', async ({ page }) => {
  await page.goto('.')
  await expect(page.locator('[aria-labelledby=h-trace]')).toContainText('candidate subscriber credential')
  await expect(page.locator('[aria-labelledby=h-collusion]')).toContainText('retains at least one eligible credential')
  await expect(page.locator('#collusion-credential-scope')).toContainText('cannot establish who copied or used the keys')
  await expect(page.locator('#collusion-credential-scope')).toContainText('does not extend the guarantee')
  await page.getByText('The bound, stated precisely', { exact: true }).click()
  await expect(page.locator('#collusion-app details')).toContainText('decoder that can be reset')
  await expect(page.locator('#collusion-app details')).toContainText('drops decoder success below that threshold')
  const result = await new AxeBuilder({ page }).include('[aria-labelledby=h-collusion]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(result.violations).toEqual([])
})

test('the AACS format is distinct from the classroom broadcast', async ({ page }) => {
  await page.goto('.')
  const panel = page.getByRole('region', { name: /Real world: AACS/ })
  await expect(panel).toContainText('uses the subset-difference family')
  await expect(panel).toContainText('AES-G3 for key derivation')
  await expect(panel).toContainText('HMAC-SHA-256, AES-GCM and an in-memory header')
  await expect(panel.getByRole('link', { name: /AACS Common Cryptographic Elements/ })).toBeVisible()
})
