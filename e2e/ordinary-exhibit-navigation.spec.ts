import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

test('ordinary exhibit jumps move keyboard focus and preserve Back', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('status', { name: 'Broadcast check summary' })).toContainText('16 of 16')
  const startingUrl = page.url()
  const navigation = page.getByRole('navigation', { name: 'Exhibits' })
  for (const id of ['exhibit-naive', 'exhibit-cover']) {
    const link = navigation.locator(`a[href="#${id}"]`)
    await link.focus()
    await link.press('Enter')
    await expect(page).toHaveURL(new RegExp(`#${id}$`))
    await expect(page.locator(`#${id}`)).toBeFocused({ timeout: 1500 })
    await expect(link).toHaveAttribute('aria-current', 'true')
    await page.goBack()
    await expect(page).toHaveURL(startingUrl)
  }
  const scan = await new AxeBuilder({ page }).include('.exhibit-strip').include('#exhibit-cover')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  expect(scan.violations).toEqual([])
})
