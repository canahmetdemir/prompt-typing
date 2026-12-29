import { expect, test } from '@playwright/test';
import { attempt, noOverflow, noViolations, PARCEL, seed, stored, version, warmup } from './ai-seed.ts';

test.use({ serviceWorkers: 'block' });

test('empty history invites to a task', async ({ page }) => {
  await page.goto('/history?lang=tr');
  await expect(page.locator('h1')).toHaveText('İlk denemen burada duracak');
  await expect(page.getByRole('link', { name: 'Bir görev seç' })).toHaveAttribute('href', /^\/(\?|$)/);
  await noViolations(page);
  await noOverflow(page);
});

test('too few marked attempts give no pattern', async ({ page }) => {
  await seed(page, [
    attempt(1, 'late-parcel', [version(PARCEL, ['goal'])]),
    attempt(2, 'first-lease', [], { draft: 'Yarım' }),
  ]);
  await page.goto('/history?lang=tr');
  await expect(page.locator('h1')).toHaveText('Bir eğilim söylemek için henüz erken');
  await expect(page.getByRole('cell', { name: 'Taslak' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'İlk kez ev kiralıyorsun' })).toHaveAttribute('href', /\/task\/first-lease\?attempt=/);
  await expect(page.getByText('Henüz ısınma yapmadın.')).toBeVisible();
});

test('names the most skipped part, lists attempts and deletes one', async ({ page }) => {
  const rows = Array.from({ length: 12 }, (_, i) => attempt(i + 1, 'late-parcel', [version(PARCEL, ['goal', 'context', 'form'])]));
  await seed(page, rows, [warmup(1, 52), warmup(2, 47)]);
  await page.goto('/history?lang=tr');
  await expect(page.locator('h1')).toHaveText('En çok ne istediğini söylemeyi unutuyorsun');
  await expect(page.getByRole('img', { name: '9 denemenin 0 tanesinde işaretli' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bunu çalıştıran bir görev seç' })).toHaveAttribute('href', /\/task\//);
  await expect(page.locator('dl')).toContainText('47');
  await expect(page.locator('dl')).toContainText('52');
  await expect(page.locator('tbody tr')).toHaveCount(9);
  await page.getByRole('button', { name: 'Daha fazla göster' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await noViolations(page);
  await noOverflow(page);

  await page.getByRole('button', { name: /^Sil/ }).first().click();
  await expect(page.getByRole('dialog')).toContainText('Geri alamazsın');
  await noViolations(page);
  await page.getByRole('button', { name: 'Denemeyi sil' }).click();
  await expect(page.locator('tbody tr')).toHaveCount(11);
  await expect(page.getByRole('heading', { name: 'Denemelerin' })).toBeFocused();
  expect(await stored(page, 'attempts')).toHaveLength(11);
});
