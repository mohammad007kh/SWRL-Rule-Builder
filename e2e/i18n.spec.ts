import { expect, type Page, test } from '@playwright/test';

const LOCALES = [
  { lang: 'en', dir: 'ltr' },
  { lang: 'tr', dir: 'ltr' },
  { lang: 'fa', dir: 'rtl' },
  { lang: 'ar', dir: 'rtl' },
] as const;

async function open(page: Page, lang: string): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.goto(`/?lang=${lang}`);
}

async function noPageOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
}

async function commonChecks(page: Page, lang: string, dir: string): Promise<void> {
  await expect(page.locator('html')).toHaveAttribute('lang', lang);
  await expect(page.locator('html')).toHaveAttribute('dir', dir);
  const card = page.locator('.zone.body .card').first();
  await expect(card.locator('.card-main')).toHaveCSS('direction', 'ltr');
  // The card stripe is on the inline-start side: left in LTR, right in RTL.
  const side = dir === 'rtl' ? 'right' : 'left';
  await expect(card).toHaveCSS(`border-${side}-width`, '4px');
  // The first sentence line keeps ?m as one isolated left-to-right token.
  const first = page.locator('.dpart.if .sline').first();
  await expect(first.locator('bdi', { hasText: /^\?m$/ })).toHaveCount(1);
  await expect(first.locator('bdi', { hasText: /^\?m$/ })).toHaveAttribute('dir', 'ltr');
  await noPageOverflow(page);
}

for (const { lang, dir } of LOCALES) {
  test.describe(`${lang} at 1440`, () => {
    test('direction, layout and isolated code', async ({ page }) => {
      await open(page, lang);
      await commonChecks(page, lang, dir);
      const palette = await page.locator('.col-palette').boundingBox();
      const output = await page.locator('.col-output').boundingBox();
      expect(palette && output).toBeTruthy();
      if (dir === 'rtl') expect(palette!.x).toBeGreaterThan(output!.x);
      else expect(palette!.x).toBeLessThan(output!.x);
      await page.getByRole('tab', { name: 'Protégé' }).click();
      await expect(page.locator('pre.code-block').first()).toHaveCSS('direction', 'ltr');
      await expect(page.locator('pre.code-block').first()).toContainText('Member(?m) ^ hasAge(?m, ?a)');
    });
  });

  test.describe(`${lang} at 390 (touch)`, () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

    test('direction, layout and isolated code', async ({ page }) => {
      await open(page, lang);
      await commonChecks(page, lang, dir);
      await page.locator('.panel-tabs button').nth(2).click();
      await expect(page.locator('.dpart.if .sline').first()).toBeVisible();
      await noPageOverflow(page);
    });
  });
}

test('the language choice is saved and survives a reload', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('combobox', { name: 'Language' }).selectOption('fa');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('.status')).not.toContainText('Rule is valid');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  expect(await page.evaluate(() => localStorage.getItem('swrl-rule-builder:lang'))).toBe('fa');
});

test('the phone menu switches the language', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByRole('button', { name: 'More actions' }).click();
  await page.getByRole('menuitemradio', { name: 'Türkçe' }).click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'tr');
  await expect(page.locator('h1')).not.toHaveText('SWRL Rule Builder');
});
