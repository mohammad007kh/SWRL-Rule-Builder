import { expect, type Page, test } from '@playwright/test';

const MINI_OWX = `<?xml version="1.0"?>
<Ontology xmlns="http://www.w3.org/2002/07/owl#" xml:base="http://ex.org/zoo" ontologyIRI="http://ex.org/zoo">
  <Declaration><Class IRI="#Animal"/></Declaration>
  <Declaration><Class IRI="#Heavy"/></Declaration>
</Ontology>`;

/** A first visit: nothing saved in this browser. */
async function firstVisit(page: Page, path = '/'): Promise<void> {
  await page.goto(path);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
}

const welcome = (page: Page) => page.getByRole('dialog', { name: 'Welcome to the SWRL Rule Builder' });

test('a first visit opens the welcome, with "load my file" focused', async ({ page }) => {
  await firstVisit(page);
  await expect(welcome(page)).toBeVisible();
  await expect(welcome(page).getByRole('button', { name: 'Let’s start: load my .owl file' })).toBeFocused();
  await expect(welcome(page).getByRole('button', { name: 'Train with the sample' })).toBeVisible();
  await expect(welcome(page).getByRole('button', { name: 'Close' })).toBeVisible();
});

test('"Let’s start" opens the same file picker as the header, and loads the file', async ({ page }) => {
  await firstVisit(page);
  const chooser = page.waitForEvent('filechooser');
  await welcome(page).getByRole('button', { name: 'Let’s start: load my .owl file' }).click();
  await (await chooser).setFiles({ name: 'zoo.owx', mimeType: 'application/owl+xml', buffer: Buffer.from(MINI_OWX) });
  await expect(welcome(page)).toHaveCount(0);
  await expect(page.locator('.notice')).toContainText('Loaded zoo.owx');
  // The student's own ontology is in use now: no welcome on the next visit.
  await page.reload();
  await expect(page.locator('.onto')).toContainText('zoo.owx');
  await expect(welcome(page)).toHaveCount(0);
});

test('opening the picker alone does not close the welcome (as if the student cancelled)', async ({ page }) => {
  await firstVisit(page);
  const chooser = page.waitForEvent('filechooser');
  await welcome(page).getByRole('button', { name: 'Let’s start: load my .owl file' }).click();
  await chooser; // No file chosen.
  await page.waitForTimeout(300);
  await expect(welcome(page)).toBeVisible();
});

test('a file that cannot be read keeps the welcome open and explains why inside it', async ({ page }) => {
  await firstVisit(page);
  const chooser = page.waitForEvent('filechooser');
  await welcome(page).getByRole('button', { name: 'Let’s start: load my .owl file' }).click();
  await (await chooser).setFiles({ name: 'x.ttl', mimeType: 'text/turtle', buffer: Buffer.from('@prefix : <http://x#> .') });
  await expect(welcome(page).getByRole('alert')).toBeVisible();
  await expect(welcome(page)).toBeVisible();
});

test('declining to replace edited rules keeps the welcome open', async ({ page }) => {
  await firstVisit(page);
  // Change the sample rules (only then is there anything to lose), and come back.
  await welcome(page).getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: '+ New' }).click();
  await expect(page.locator('.rulelist tbody tr')).toHaveCount(4);
  await page.waitForTimeout(800); // Let the autosave run.
  await page.reload();
  await expect(welcome(page)).toBeVisible();
  page.once('dialog', (d) => void d.dismiss());
  const owl = MINI_OWX.replace('</Ontology>', '<DLSafeRule><Body><ClassAtom><Class IRI="#Animal"/><Variable IRI="urn:swrl:var#x"/></ClassAtom></Body><Head><ClassAtom><Class IRI="#Heavy"/><Variable IRI="urn:swrl:var#x"/></ClassAtom></Head></DLSafeRule></Ontology>');
  const chooser = page.waitForEvent('filechooser');
  await welcome(page).getByRole('button', { name: 'Let’s start: load my .owl file' }).click();
  await (await chooser).setFiles({ name: 'zoo.owx', mimeType: 'application/owl+xml', buffer: Buffer.from(owl) });
  await expect(welcome(page)).toContainText('Nothing changed');
  await expect(welcome(page)).toBeVisible();
});

test('"Train with the sample" closes the welcome and is remembered', async ({ page }) => {
  await firstVisit(page);
  await welcome(page).getByRole('button', { name: 'Train with the sample' }).click();
  await expect(welcome(page)).toHaveCount(0);
  await expect(page.locator('.rulelist tbody tr').first()).toContainText('R1_AdultMember');
  await page.reload();
  await expect(page.locator('.card').first()).toBeVisible();
  await expect(welcome(page)).toHaveCount(0);
});

test('✕ and Esc close the welcome for now; it comes back on the next visit', async ({ page }) => {
  await firstVisit(page);
  await welcome(page).getByRole('button', { name: 'Close' }).click();
  await expect(welcome(page)).toHaveCount(0);
  await page.reload();
  await expect(welcome(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(welcome(page)).toHaveCount(0);
});

test('the welcome is translated and right-to-left in Persian', async ({ page }) => {
  await firstVisit(page, '/?lang=fa');
  const dialog = page.getByRole('dialog', { name: 'به سازندهٔ قاعدهٔ SWRL خوش آمدید' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('direction', 'rtl');
  // The close button sits on the inline-end side: on the left in right-to-left pages.
  const box = await dialog.boundingBox();
  const close = await dialog.getByRole('button', { name: 'بستن' }).boundingBox();
  expect(box && close && close.x < box.x + box.width / 2).toBe(true);
});

test.describe('phone (390 x 844)', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('the welcome fits the screen', async ({ page }) => {
    await firstVisit(page);
    const box = await welcome(page).boundingBox();
    expect(box && box.x >= 0 && box.x + box.width <= 390 && box.y >= 0 && box.y + box.height <= 844).toBe(true);
  });
});
