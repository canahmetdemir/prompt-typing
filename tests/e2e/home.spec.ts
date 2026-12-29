import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import type { Catalog } from '../../src/contracts/content.ts';

const { tasks } = JSON.parse(
  readFileSync(new URL('../../src/content/generated/catalog.json', import.meta.url), 'utf8'),
) as Catalog;

async function seedAttempt(page: Page, attempt: Record<string, unknown>): Promise<void> {
  await page.goto('/?lang=tr');
  await expect(page.locator('h1')).toBeVisible();
  await page.evaluate((value) => new Promise<void>((resolve, reject) => {
    const open = indexedDB.open('prompt-typing');
    open.onsuccess = () => {
      const tx = open.result.transaction('attempts', 'readwrite');
      tx.objectStore('attempts').put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  }), attempt);
  await page.reload();
}

const attemptFor = (taskId: string, over: Record<string, unknown> = {}) => ({
  id: `a-${taskId}`, startedAt: 1, updatedAt: Date.now(), taskId, taskRev: 1, lang: 'tr', draft: 'Merhaba', versions: [],
  ...over,
});

const heroTitle = (page: Page) => page.locator('h1');
const cards = (page: Page) => page.locator('a[data-topic]');

test('a first visit explains the app and leads to a task', async ({ page }) => {
  await page.goto('/?lang=tr');
  await expect(heroTitle(page)).toHaveText('Yapay zekâya ne istediğini söyle');
  await expect(page.getByRole('region', { name: 'Bir parçası eksik örnek prompt' })).toBeVisible();
  await expect(cards(page)).toHaveCount(4);
  await page.getByRole('link', { name: 'İlk prompt’unu yaz' }).click();
  await expect(page).toHaveURL(/\/task\/[a-z0-9-]+\?lang=tr$/);
});

test('a returning visit suggests an untried task, offers a warm-up and the draft', async ({ page }) => {
  const tried = tasks[0]!;
  await seedAttempt(page, attemptFor(tried.id));

  const title = await heroTitle(page).innerText();
  const hero = tasks.find((t) => t.title.tr === title)!;
  expect(hero.id).not.toBe(tried.id);

  const write = page.getByRole('link', { name: 'Prompt’unu yaz' });
  await expect(write).toHaveAttribute('href', `/task/${hero.id}`);
  const warm = page.getByRole('link', { name: 'Önce ısın' });
  const [, warmId] = /\/warmup\/([^?]+)\?next=/.exec((await warm.getAttribute('href'))!)!;
  const warmTask = tasks.find((t) => t.id === warmId)!;
  expect(warmTask.topic).toBe(hero.topic);
  expect(warmTask.id).not.toBe(hero.id);

  await expect(page.getByRole('link', { name: /Yarım kalan taslağın var/ }))
    .toHaveAttribute('href', `/task/${tried.id}?attempt=a-${tried.id}`);

  // Süzgeç ayara yazılır; başlık değişmez.
  await page.getByRole('button', { name: 'Yazılım' }).click();
  await expect(heroTitle(page)).toHaveText(title);
  const codeTasks = tasks.filter((t) => t.topic === 'code' && t.id !== hero.id);
  await expect(cards(page)).toHaveCount(codeTasks.length);
  expect(await page.evaluate(() => localStorage.getItem('pt.settings'))).toContain('"topic":"code"');
});

test('done tasks come last with a written note', async ({ page }) => {
  const done = tasks.find((t) => t.topic === 'message')!;
  const version = {
    savedAt: 1, text: 'x', marks: [], review: null, output: null,
    stats: { firstKeyMs: 1, activeMs: 1, typedChars: 1, pastedChars: 0, deletedChars: 0, pauses: [] },
  };
  await seedAttempt(page, attemptFor(done.id, { draft: null, versions: [version] }));
  await page.getByRole('button', { name: 'Yazışma' }).click();
  await expect(cards(page).last()).toContainText('Bunu yaptın');
  await expect(cards(page).last()).toContainText(done.title.tr);
  await expect(page.getByText('Yarım kalan taslağın var')).toHaveCount(0);
});

for (const scheme of ['light', 'dark'] as const) {
  test(`has no detectable accessibility violations in ${scheme}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto('/?lang=tr');
    await expect(cards(page).first()).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await seedAttempt(page, attemptFor(tasks[0]!.id));
    await expect(page.getByText('Yarım kalan taslağın var')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

for (const width of [320, 390]) {
  test(`does not scroll sideways at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const lang of ['tr', 'en']) {
      await page.goto(`/?lang=${lang}`);
      await expect(cards(page).first()).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    }
  });
}
