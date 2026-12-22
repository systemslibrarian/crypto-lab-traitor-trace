import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('ordinary broadcast validates message length independently of a malformed link', async ({ page }) => {
  await page.goto('.')
  const cover = page.locator('#cover-app')
  const message = cover.getByRole('textbox', { name: 'Broadcast message:' })
  const summary = cover.getByRole('status', { name: 'Broadcast check summary' })
  await expect(summary).toContainText('16 of 16 receiver outcomes matched')

  const atLimit = 'a'.repeat(118) + '🍎'
  await message.fill(atLimit + 'b')
  await expect(message).toHaveAttribute('aria-invalid', 'true')
  await page.evaluate(() => { location.hash = 'm=css&r=7,12' })
  await expect(summary).toContainText('unrecognized cover method')
  await expect(cover.locator('.header-list')).toHaveCount(0)

  await message.fill(atLimit)
  await expect(message).not.toHaveAttribute('aria-invalid', 'true')
  await expect(summary).toContainText('No broadcast was computed')
  await message.fill(atLimit + 'b')
  await expect(message).toHaveAttribute('aria-invalid', 'true')
  await expect(summary).toContainText('Shorten the message to 120 units or fewer')
  await expect(cover.locator('.header-list')).toHaveCount(0)

  await message.fill(atLimit)
  const cs = cover.getByRole('radio', { name: 'Complete subtree (CS)' })
  await cs.press('Space')
  await expect(cs).toBeFocused()
  await expect(summary).toContainText('16 of 16 receiver outcomes matched')
  await expect(cover.locator('.header-list li')).toHaveCount(6)
  const { violations } = await new AxeBuilder({ page }).include('#cover-app')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(violations).toEqual([])
})
