import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Catalog, Task } from '../../src/contracts/content.ts';

const { tasks } = JSON.parse(
  readFileSync(new URL('../../src/content/generated/catalog.json', import.meta.url), 'utf8'),
) as Catalog;

const length = (t: Task) => [...t.example.tr].length;
const longest = tasks.reduce((a, b) => (length(b) > length(a) ? b : a));
const shortest = tasks.reduce((a, b) => (length(b) < length(a) ? b : a));
const next = tasks.find((t) => t.topic === shortest.topic && t.id !== shortest.id)!;

const field = (page: Page) => page.getByRole('textbox', { name: 'Örneği buraya yaz' });
const cell = (page: Page, i: number) => page.locator(`[data-i="${i}"]`);

async function open(page: Page, task: Task, query = '?lang=tr'): Promise<void> {
  await page.goto(`/warmup/${task.id}${query}`);
  await expect(field(page)).toBeFocused();
}

test('types Turkish text, corrects a mistake and finishes', async ({ page }) => {
  const text = shortest.example.tr;
  await open(page, shortest, `?next=${next.id}&lang=tr`);
  await expect(page.getByText(`${text.length} karakter kaldı`)).toBeVisible();

  await page.keyboard.type(text.slice(0, 3));
  await page.keyboard.type('ğ');
  await expect(cell(page, 3)).toHaveAttribute('data-s', 'wrong');
  await page.keyboard.press('Backspace');
  await expect(cell(page, 3)).toHaveAttribute('data-s', 'pending');
  await expect(field(page)).toHaveValue(text.slice(0, 3));

  await page.keyboard.type(text.slice(3), { delay: 5 });
  await expect(page.locator('h1')).toBeFocused();
  await expect(page.getByRole('heading', { name: 'Bu ısınma' })).toBeVisible();
  await expect(page.getByText('rekora sayılmıyor')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Göreve geç' })).toHaveAttribute('href', `/task/${next.id}`);

  const saved = await page.evaluate(() => new Promise<{ taskId: string; correct: number }[]>((resolve) => {
    const request = indexedDB.open('prompt-typing');
    request.onsuccess = () => {
      const all = request.result.transaction('warmups').objectStore('warmups').getAll();
      all.onsuccess = () => resolve(all.result.map((w) => ({ taskId: w.taskId, correct: w.analysis.counts.correct })));
    };
  }));
  expect(saved).toEqual([{ taskId: shortest.id, correct: text.length }]);

  await page.getByRole('button', { name: 'Bir daha yaz' }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue('');
});

test('restart, losing focus, blocking and skipping', async ({ page }) => {
  await open(page, shortest);
  await page.keyboard.type('qqqqqqqqqqqq');
  await expect(page.getByRole('status').filter({ hasText: 'sil' })).toBeVisible();
  await page.getByRole('button', { name: 'Baştan başla' }).click();
  await expect(field(page)).toHaveValue('');
  await expect(cell(page, 0)).toHaveAttribute('data-s', 'pending');

  await field(page).blur();
  await expect(page.getByText('Yazmak için metne tıkla ya da dokun.')).toBeVisible();
  const letter = (await cell(page, 3).boundingBox())!;
  await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2);
  await expect(field(page)).toBeFocused();

  await expect(page.getByRole('link', { name: 'Isınmayı geç' })).toHaveAttribute('href', '/');
});

test('says so when the task does not exist', async ({ page }) => {
  await page.goto('/warmup/nothing-here?lang=en');
  await expect(page.locator('h1')).toHaveText('This task was not found');
  await expect(page.getByRole('link', { name: 'Back to start' })).toBeVisible();
});

test('wraps the longest example on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, longest);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const box = (await page.locator('[translate="no"][class*="text"]').boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(390);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility violations in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page, shortest);
    await page.keyboard.type(`${shortest.example.tr.slice(0, 5)}q`);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.keyboard.press('Backspace');
    await page.keyboard.type(shortest.example.tr.slice(5));
    await expect(page.locator('h1')).toBeFocused();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}
