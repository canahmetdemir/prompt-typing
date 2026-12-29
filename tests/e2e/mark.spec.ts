import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/task/late-parcel?lang=tr');
  const field = page.getByRole('textbox');
  await field.fill('Mağazaya bir e-posta yaz. Masa lambası gelmedi.');
  await field.press('ControlOrMeta+Enter');
  await expect(page).toHaveURL(/mark/);
  await expect(page.getByRole('radio', { name: 'Ne yapılacak' })).toBeChecked();
}

test('marking works with the keyboard alone and survives a reload', async ({ page }) => {
  await open(page);
  const first = page.getByRole('button', { name: /Mağazaya/ });
  const second = page.getByRole('button', { name: /Masa lambası/ });
  await page.getByRole('radio', { name: 'Ne yapılacak' }).focus();
  await first.focus();
  await page.keyboard.press('Enter');
  await expect(first).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('radio', { name: 'Ne yapılacak' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Durum' })).toBeChecked();
  await second.focus();
  await page.keyboard.press('Space');
  await expect(second).toHaveAccessibleName(/Durum/);
  await expect(page.locator('[data-busy]')).toHaveCount(0);
  await page.reload();
  await expect(second).toHaveAccessibleName(/Durum/);
  await expect(page.getByRole('radio', { name: 'Beklediğin sonuç' })).toBeChecked();
  await expect(page.getByText('Henüz cümle seçmediğin parçalar: Beklediğin sonuç, Dil ve biçim.')).toBeVisible();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ne istediğini söylemeyi unuttun');
});

test('a blank marking is explained and allowed', async ({ page }) => {
  await open(page);
  await expect(page.getByText('İstersen boş bırakıp karşılaştırabilirsin.')).toBeVisible();
  await page.getByRole('link', { name: 'Örnekle karşılaştır' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Örnekle yan yana bak');
  await expect(page.getByRole('link', { name: 'Cümlelerini işaretle' })).toBeVisible();
});

test('a failing mark save says so', async ({ page }) => {
  await open(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: /Mağazaya/ }).click();
  await expect(page.getByRole('alert')).toContainText('İşaretlerin saklanamadı');
});

test('an unknown attempt says so', async ({ page }) => {
  await page.goto('/attempt/nope/mark?lang=tr');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bu deneme bulunamadı');
});

for (const scheme of ['light', 'dark'] as const) {
  test(`mark screen passes axe in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page);
    await page.getByRole('button', { name: /Mağazaya/ }).click();
    // Renk süpürmesi bitsin.
    await page.waitForTimeout(300);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

test('mark screen fits 390 and 320 pixels', async ({ page }) => {
  await open(page);
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
});
