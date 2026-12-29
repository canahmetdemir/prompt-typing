import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page, mark: boolean) {
  await page.goto('/task/late-parcel?lang=tr');
  const field = page.getByRole('textbox');
  await field.pressSequentially('Mağazaya bir e-posta yaz. Masa lambası gelmedi.');
  await field.press('ControlOrMeta+Enter');
  await expect(page).toHaveURL(/mark/);
  if (mark) await page.getByRole('button', { name: /Mağazaya/ }).click();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page).not.toHaveURL(/mark/);
}

test('unmarked sentences stay visible and actions lead on', async ({ page }) => {
  await open(page, true);
  await expect(page.getByRole('listitem').filter({ hasText: 'Masa lambası gelmedi.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Yapay zekâya sor' })).toHaveAttribute('href', /review\?.*v=1/);
  await expect(page.getByRole('link', { name: 'İşaretleri değiştir' })).toHaveAttribute('href', /mark\?v=1/);
  await expect(page.getByRole('link', { name: 'Sıradaki görev' })).toHaveAttribute('href', /^\//);
  await expect(page.getByRole('link', { name: 'İki sürümü çalıştır' })).toHaveCount(0);
});

test('the English interface keeps the attempt language', async ({ page }) => {
  await open(page, true);
  await page.goto(`${page.url().replace('lang=tr', 'lang=en')}`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('You forgot to say what you want');
  await expect(page.locator('[lang="tr"]').filter({ hasText: 'Mağazaya' }).first()).toBeVisible();
});

test('an unknown attempt says so', async ({ page }) => {
  await page.goto('/attempt/nope?lang=tr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bu deneme bulunamadı');
});

for (const mark of [true, false]) {
  for (const scheme of ['light', 'dark'] as const) {
    test(`compare screen passes axe in ${scheme}, ${mark ? 'marked' : 'unmarked'}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await open(page, mark);
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    });
  }

  test(`compare screen fits 390 and 320 pixels, ${mark ? 'marked' : 'unmarked'}`, async ({ page }) => {
    await open(page, mark);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 800 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
