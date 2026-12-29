import { expect, test } from '@playwright/test';
import {
  attempt, connect, httpError, KEY, mockAi, noOverflow, noViolations, PARCEL, RESULT, reviewJson, seed, sse, stored,
  uuid, version,
} from './ai-seed.ts';

test.use({ serviceWorkers: 'block' });

const one = () => [attempt(1, 'late-parcel', [version(PARCEL, ['goal', 'context', 'form'])])];
const two = () => [attempt(1, 'late-parcel', [
  version(PARCEL, ['goal', 'context', 'form']),
  version(`${PARCEL} ${RESULT}`, ['goal', 'context', 'form', 'result']),
])];
const review = `/attempt/${uuid(1)}/review?lang=tr`;
const run = `/attempt/${uuid(1)}/run?lang=tr`;
const h1 = 'h1';

test('review without a key sends nothing and offers to add a key or copy', async ({ page }) => {
  const posts = await mockAi(page, (route) => route.abort());
  await seed(page, one());
  await page.goto(review);
  await expect(page.locator(h1)).toHaveText('Bir de yapay zekâya sor');
  await page.getByRole('button', { name: 'Anahtar ekle' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: () => Promise.reject(new Error('no')) }, configurable: true,
  }));
  await page.getByRole('button', { name: 'Metni kopyala' }).click();
  await expect(page.getByRole('textbox')).toHaveValue(/<user_prompt>\nMağazaya bir e-posta yaz\./);
  expect(posts).toHaveLength(0);
  await noViolations(page);
  await noOverflow(page);
});

test('review is asked once, stored and shown as text', async ({ page }) => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const posts = await mockAi(page, async (route) => {
    await gate;
    await route.fulfill(sse(reviewJson({ tip: '<img src=x onerror="window.pwned=1"> ekle' })));
  });
  await seed(page, one());
  await connect(page);
  await page.goto(review);
  await expect(page.locator(h1)).toHaveText('Bir de yapay zekâya sor');
  expect(posts).toHaveLength(0);

  await page.getByRole('button', { name: 'Yorum iste (Claude)' }).dblclick();
  await expect(page.locator(h1)).toHaveText('Claude okuyor');
  release();

  await expect(page.locator(h1)).toHaveText('Paranı mı, yeni bir tarih mi istiyorsun?');
  await expect(page.getByText('<img src=x onerror="window.pwned=1"> ekle')).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'ne istiyorsun?' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Durum açık' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bir şey daha' })).toBeVisible();
  await expect(page.getByText('Yorumu Claude yazdı (model: claude-test)')).toBeVisible();
  expect(posts).toHaveLength(1);
  expect(posts[0]!.body.model).toBe('claude-test');

  await page.reload();
  await expect(page.locator(h1)).toHaveText('Paranı mı, yeni bir tarih mi istiyorsun?');
  expect(posts).toHaveLength(1);
  await noViolations(page);
  await noOverflow(page);

  await page.getByRole('button', { name: 'Yeniden sor' }).click();
  await expect(page.getByText('Yeniden sormak yeni, ücretli bir istektir.')).toBeVisible();
  expect(posts).toHaveLength(1);
});

test('a finished request can be stopped and nothing is saved', async ({ page }) => {
  await mockAi(page, () => new Promise(() => {}));
  await seed(page, one());
  await connect(page);
  await page.goto(review);
  await page.getByRole('button', { name: 'Yorum iste (Claude)' }).press('Enter');
  await expect(page.getByRole('button', { name: 'Durdur' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator(h1)).toHaveText('Durduruldu');
  await expect(page.locator('.shell')).not.toHaveAttribute('data-busy');
  expect(JSON.stringify(await stored(page, 'attempts'))).toContain('"review":null');
});

test('errors and unreadable answers are explained, without retrying by itself', async ({ page }) => {
  const posts = await mockAi(page, (route, n) =>
    route.fulfill(n === 1 ? httpError(401, 'authentication_error') : sse('düz yazı <b>kalın</b>')));
  await seed(page, one());
  await connect(page);
  await page.goto(review);
  await page.getByRole('button', { name: 'Yorum iste (Claude)' }).click();
  await expect(page.locator(h1)).toHaveText('Claude bu anahtarı kabul etmedi');
  await expect(page.getByRole('button', { name: 'Anahtarı değiştir' })).toBeVisible();
  expect(await page.content()).not.toContain(KEY);
  expect(posts).toHaveLength(1);
  await noViolations(page);

  await page.reload();
  await page.getByRole('button', { name: 'Yorum iste (Claude)' }).click();
  await expect(page.locator(h1)).toHaveText('Yanıt beklenen biçimde gelmedi');
  await page.getByRole('button', { name: 'Yanıtı göster' }).click();
  await expect(page.getByRole('region', { name: 'Gelen yanıt' })).toHaveText('düz yazı <b>kalın</b>');
  expect(posts).toHaveLength(2);
});

test('offline review offers only copying', async ({ page, context }) => {
  await seed(page, one());
  await connect(page);
  await page.goto(review);
  await expect(page.locator(h1)).toHaveText('Bir de yapay zekâya sor');
  await context.setOffline(true);
  await expect(page.locator(h1)).toHaveText('Çevrimdışısın');
  await expect(page.getByRole('button', { name: 'Metni kopyala' })).toBeVisible();
});

test('a missing attempt says so', async ({ page }) => {
  for (const path of [review, run]) {
    await page.goto(path);
    await expect(page.locator(h1)).toHaveText('Bu deneme bulunamadı');
    await expect(page.getByRole('link', { name: 'Başlangıca dön' })).toBeVisible();
  }
});

test('run sends the text unchanged, one column per version, both only on request', async ({ page }) => {
  const posts = await mockAi(page, (route, n) =>
    route.fulfill(sse(n === 1 ? 'İlk cevap\n<script>window.pwned=1</script>' : 'İkinci cevap', n === 3 ? 'max_tokens' : 'end_turn')));
  await seed(page, two());
  await connect(page);
  await page.goto(run);
  await expect(page.locator(h1)).toHaveText('İki sürümünü yan yana çalıştır');
  await expect(page.locator('mark')).toContainText(RESULT);
  await expect(page.getByText('İki ayrı, ücretli istek gönderir.')).toBeVisible();
  expect(posts).toHaveLength(0);
  await noViolations(page);

  await page.getByRole('button', { name: 'İkisini sırayla çalıştır' }).click();
  await expect(page.locator(h1)).toHaveText('Tek cümle ekledin, cevap değişti');
  await expect(page.getByText('<script>window.pwned=1</script>')).toBeVisible();
  expect(await page.evaluate(() => 'pwned' in window)).toBe(false);
  expect(posts.map((p) => (p.body.messages as { content: string }[])[0]!.content)).toEqual([PARCEL, `${PARCEL} ${RESULT}`]);
  expect(posts.every((p) => !('system' in p.body))).toBe(true);
  await noViolations(page);
  await noOverflow(page);

  await page.getByRole('button', { name: 'Yeniden çalıştır' }).first().click();
  await expect(page.locator(h1)).toHaveText('Cevaplardan biri yarıda kaldı');
  await expect(page.getByText('Cevap uzunluk sınırında kesildi.')).toBeVisible();
  await page.reload();
  await expect(page.getByText('İkinci cevap').first()).toBeVisible();
  expect(posts).toHaveLength(3);
});

test('run with one version shows one column and copies the prompt without a key', async ({ page }) => {
  await seed(page, one());
  await page.goto(`${run}&v=7`);
  await expect(page.locator(h1)).toHaveText('Bu prompt’a ne cevap gelecek?');
  await expect(page.getByRole('heading', { name: 'Prompt’un' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Anahtar ekle' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Çalıştır', exact: true })).toHaveCount(0);
  await noViolations(page);
});

test('the key appears only in the auth header of its provider', async ({ page }) => {
  const console: string[] = [];
  const urls: string[] = [];
  const leaks: string[] = [];
  page.on('console', (m) => console.push(m.text()));
  page.on('request', (r) => {
    urls.push(r.url());
    for (const [name, value] of Object.entries(r.headers())) {
      if (value.includes(KEY) && !(r.url().startsWith('https://api.anthropic.com/') && name === 'x-api-key')) leaks.push(name);
    }
    if (r.postData()?.includes(KEY)) leaks.push('body');
  });
  const posts = await mockAi(page, (route, n) =>
    route.fulfill(n === 1 ? sse(reviewJson()) : n === 2 ? sse('Cevap') : httpError(429, 'rate_limit_error')));
  await seed(page, one());
  await connect(page);
  await page.goto(review);
  await page.getByRole('button', { name: 'Yorum iste (Claude)' }).click();
  await expect(page.getByRole('heading', { name: 'Senden anladığım' })).toBeVisible();
  await page.goto(run);
  await page.getByRole('button', { name: 'Çalıştır', exact: true }).click();
  await expect(page.getByText('Cevap', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Yeniden çalıştır' }).click();
  await expect(page.getByRole('heading', { name: 'Çok sık sordun' })).toBeVisible();

  expect(posts[0]!.headers['x-api-key']).toBe(KEY);
  expect(await page.content()).not.toContain(KEY);
  expect(JSON.stringify(await stored(page, 'attempts'))).not.toContain(KEY);
  await page.goto('/settings?lang=tr');
  await expect(page.getByText('Anahtar Zq9x ile bitiyor')).toBeVisible();
  expect(await page.content()).not.toContain(KEY);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Dosyaya aktar' }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  const file = Buffer.concat(chunks).toString();
  expect(file).toContain('"format":"prompt-typing"');
  expect(file).not.toContain(KEY);
  expect(urls.join()).not.toContain(KEY);
  expect(console.join()).not.toContain(KEY);
  expect(leaks).toEqual([]);
});
