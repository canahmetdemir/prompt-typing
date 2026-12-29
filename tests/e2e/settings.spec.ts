import { expect, test } from '@playwright/test';
import {
  attempt, connect, exportFile, KEY, mockAi, modelList, noOverflow, noViolations, PARCEL, seed, stored, version, warmup,
} from './ai-seed.ts';

test.use({ serviceWorkers: 'block' });

test('appearance settings apply and persist', async ({ page }) => {
  await page.goto('/settings?lang=tr');
  await page.getByRole('group', { name: 'Arayüz dili' }).getByLabel('English').check();
  await expect(page.locator('h1')).toHaveText('Settings');
  await page.getByRole('group', { name: 'Task language' }).getByLabel('Türkçe').check();
  await page.getByRole('group', { name: 'Theme' }).getByLabel('Dark').check();
  await page.getByRole('group', { name: 'Warm-up' }).getByLabel('Skip').check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pt.settings')!)))
    .toMatchObject({ uiLang: 'en', textLang: 'tr', theme: 'dark', skipWarmup: true });
  await page.getByRole('link', { name: /How are the numbers/ }).click();
  await expect(page.locator('h1')).toHaveText('What you write stays with you');
});

test('connects a key, lists models and deletes the key', async ({ page }) => {
  await mockAi(page, (route) => route.fulfill(modelList('model-a', 'model-b')));
  await page.goto('/settings?lang=tr');
  await page.getByRole('button', { name: 'Anahtar ekle' }).click();
  await page.getByLabel('API anahtarı').fill(KEY);
  await page.getByRole('button', { name: 'Bağlan' }).click();
  await page.getByRole('button', { name: 'Bu modeli kullan' }).click();
  await expect(page.getByText('Claude bağlı')).toBeVisible();
  await expect(page.getByText('Anahtar Zq9x ile bitiyor')).toBeVisible();
  await expect(page.getByText('Sekme kapanınca silinir').first()).toBeVisible();
  await page.getByRole('button', { name: 'Bağlantıyı sına' }).click();
  await expect(page.getByText('Listedeki model sayısı: 2.')).toBeVisible();
  await page.getByLabel('Model', { exact: true }).selectOption('model-b');
  await expect(page.getByText('Model değişti.')).toBeVisible();
  await noViolations(page);
  await noOverflow(page);

  await page.getByRole('button', { name: 'Anahtarı sil' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Anahtarı sil' }).click();
  await expect(page.getByText('Anahtar bu tarayıcıdan silindi.')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('pt.key.anthropic'))).toBeNull();
});

test('a model that left the list must be chosen again', async ({ page }) => {
  await mockAi(page, (route) => route.fulfill(modelList('model-a')));
  await page.goto('/settings?lang=tr');
  await connect(page, 'old-model');
  await page.reload();
  await page.getByRole('button', { name: 'Bağlantıyı sına' }).click();
  await expect(page.getByText('Seçtiğin model listede yok.')).toBeVisible();
});

test('import reports what it did and explains bad files', async ({ page }) => {
  await page.goto('/settings?lang=tr');
  const file = page.locator('input[type=file]');
  const give = (text: string) => file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  const data = exportFile([attempt(1, 'late-parcel', [version(PARCEL)])], [warmup(1, 40)]);
  await give(data);
  await expect(page.getByText('Eklenen kayıt: 2.')).toBeVisible();
  await give(data);
  await expect(page.getByText('Eklenen kayıt: 0. Zaten bulunduğu için atlanan: 2.')).toBeVisible();
  await give('{"nope":1}');
  await expect(page.getByRole('alert')).toContainText('aktarılmış bir dosya değil');
  await give(data.replace('"schemaVersion":1', '"schemaVersion":99'));
  await expect(page.getByRole('alert')).toContainText('daha yeni bir sürümle');
  await give(' '.repeat(20 * 1024 * 1024 + 1));
  await expect(page.getByRole('alert')).toContainText('Dosya çok büyük');
});

test('delete all removes records, settings and keys', async ({ page }) => {
  await seed(page, [attempt(1, 'late-parcel', [version(PARCEL)])], [warmup(1, 40)]);
  await connect(page);
  await page.evaluate(() => localStorage.setItem('pt.key.openai', 'fake-other'));
  await page.reload();
  await page.getByRole('button', { name: 'Tüm veriyi sil' }).click();
  await expect(page.getByRole('dialog')).toContainText('Silinecek deneme: 1. Silinecek ısınma sonucu: 1.');
  await noViolations(page);
  await noOverflow(page);
  await page.getByRole('button', { name: 'Hepsini sil' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await stored(page, 'attempts')).toHaveLength(0);
  expect(await stored(page, 'warmups')).toHaveLength(0);
  const left = await page.evaluate(() => ({
    keys: [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('pt.key.')),
    settings: JSON.parse(localStorage.getItem('pt.settings')!) as object,
  }));
  expect(left.keys).toEqual([]);
  expect(left.settings).toMatchObject({ uiLang: null, ai: null });
  await expect(page.locator('main')).not.toContainText('Zq9x');
});
