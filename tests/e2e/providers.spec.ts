// NVIDIA, OpenRouter ve kendi sunucun. Bütün yapay zekâ istekleri ve geçit durumu sahtedir.
import { expect, test, type Page, type Route } from '@playwright/test';
import {
  attempt, noOverflow, noViolations, PARCEL, reviewJson, seed, stored, uuid, version,
} from './ai-seed.ts';

test.use({ serviceWorkers: 'block' });

const KEY = 'nvapi-e2e-not-a-real-key-Qx7p';
const SERVER = 'http://localhost:8000/v1';
const review = `/attempt/${uuid(1)}/review?lang=tr`;
const run = `/attempt/${uuid(1)}/run?lang=tr`;
const one = () => [attempt(1, 'late-parcel', [version(PARCEL, ['goal', 'context', 'form'])])];
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type' };

const relay = (page: Page, nvidia: boolean) =>
  page.route('**/relay/status', (route) => route.fulfill({ json: { nvidia } }));

const models = (route: Route, ...ids: string[]) =>
  route.fulfill({ headers: CORS, json: { data: ids.map((id) => ({ id, created: 1 })) } });

const answer = (route: Route, text: string) => route.fulfill({
  headers: { ...CORS, 'content-type': 'text/event-stream' },
  body: [
    { choices: [{ delta: { content: '<think>gizli düşünce</th' } }] },
    { choices: [{ delta: { content: `ink>\n\n${text}` }, finish_reason: 'stop' }] },
  ].map((e) => `data: ${JSON.stringify(e)}\n\n`).join('') + 'data: [DONE]\n\n',
});

/** Anahtarın yalnızca beklenen adrese, kimlik başlığında gittiğini izler. */
function watchKey(page: Page, prefix: (url: string) => boolean) {
  const leaks: string[] = [];
  const console: string[] = [];
  page.on('console', (m) => console.push(m.text()));
  page.on('request', (r) => {
    for (const [name, value] of Object.entries(r.headers())) {
      if (value.includes(KEY) && !(name === 'authorization' && prefix(r.url()))) leaks.push(`${name} ${r.url()}`);
    }
    if (r.postData()?.includes(KEY) || r.url().includes(KEY)) leaks.push(r.url());
  });
  return () => {
    expect(leaks).toEqual([]);
    expect(console.join()).not.toContain(KEY);
  };
}

async function exported(page: Page) {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Dosyaya aktar' }).click();
  const chunks: Buffer[] = [];
  for await (const chunk of await (await download).createReadStream()) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString();
}

async function save(page: Page, provider: string, key: string, model: string, server: string | null = null) {
  await page.evaluate(([provider, key, model, server]) => {
    if (key) localStorage.setItem(`pt.key.${provider}`, key);
    localStorage.setItem('pt.settings', JSON.stringify({ v: 1, ai: { provider, model }, customServer: server }));
  }, [provider, key, model, server] as const);
}

test('NVIDIA: says where the key goes, checks it only on use, asks for a model', async ({ page }) => {
  const origin = () => new URL(page.url()).origin;
  const clean = watchKey(page, (url) => url.startsWith(`${origin()}/relay/nvidia/v1/`));
  await relay(page, true);
  let posts = 0;
  await page.route('**/relay/nvidia/v1/models', (route) => models(route, 'z/glm', 'nvidia/embed-qa-4', 'a/gemma'));
  await page.route('**/relay/nvidia/v1/chat/completions', (route) => (++posts === 1
    ? route.fulfill({ status: 401, contentType: 'application/problem+json', body: JSON.stringify({ status: 401, detail: KEY }) })
    : answer(route, reviewJson())));
  await seed(page, one());
  await page.goto(review);
  await page.getByRole('button', { name: 'Anahtar ekle' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'NVIDIA' }).check();
  await expect(dialog).toContainText('bu uygulamayı sunan sunucudan geçer');
  await expect(dialog.getByRole('link', { name: 'NVIDIA’da anahtar aç' }))
    .toHaveAttribute('href', 'https://build.nvidia.com/settings/api-keys');
  await noViolations(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  await dialog.getByLabel('API anahtarı').fill(KEY);
  await dialog.getByRole('button', { name: 'Bağlan' }).click();
  await expect(dialog).toContainText('ilk yorum veya çalıştırma isteğinde sınanacak');
  await expect(dialog).not.toContainText('kabul etti');
  const select = dialog.getByLabel('Model', { exact: true });
  await expect(select).toHaveValue('');
  await expect(select.locator('option')).toHaveText(['Bir model seç', 'a/gemma', 'z/glm']);
  await dialog.getByRole('button', { name: 'Bu modeli kullan' }).click();
  await expect(dialog).toContainText('Önce bir model seç.');
  await select.selectOption('z/glm');
  await dialog.getByRole('button', { name: 'Bu modeli kullan' }).click();

  await expect(page.getByText('Yolda bu uygulamayı sunan sunucudan geçer')).toBeVisible();
  await page.getByRole('button', { name: 'Yorum iste (NVIDIA)' }).click();
  await expect(page.locator('h1')).toHaveText('NVIDIA bu anahtarı kabul etmedi');
  await page.reload();
  await page.getByRole('button', { name: 'Yorum iste (NVIDIA)' }).click();
  await expect(page.locator('h1')).toHaveText('Paranı mı, yeni bir tarih mi istiyorsun?');
  await expect(page.locator('main')).not.toContainText('gizli düşünce');

  await page.goto('/settings?lang=tr');
  await expect(page.getByText('NVIDIA bağlı')).toBeVisible();
  await page.getByRole('button', { name: 'Bağlantıyı sına' }).click();
  await expect(page.getByText('NVIDIA model listesi geldi. Model sayısı: 2.')).toBeVisible();
  await expect(page.getByText('Bağlantı çalışıyor')).toHaveCount(0);
  await noViolations(page);
  await noOverflow(page);
  expect(await exported(page)).not.toContain(KEY);
  expect(await page.content()).not.toContain(KEY);
  expect(JSON.stringify(await stored(page, 'attempts'))).not.toContain(KEY);
  clean();
});

test('NVIDIA switched off: not offered, and a saved key sends nothing', async ({ page }) => {
  await relay(page, false);
  const sent: string[] = [];
  page.on('request', (r) => { if (r.url().includes('/relay/nvidia')) sent.push(r.url()); });
  await seed(page, one());
  await page.goto('/settings?lang=tr');
  await page.getByRole('button', { name: 'Anahtar ekle' }).click();
  await expect(page.getByRole('dialog').getByRole('radio', { name: 'OpenRouter' })).toBeVisible();
  await expect(page.getByRole('radio', { name: 'NVIDIA' })).toHaveCount(0);
  await page.keyboard.press('Escape');

  await save(page, 'nvidia', KEY, 'z/glm');
  await page.reload();
  await expect(page.getByText('NVIDIA burada kullanılamıyor')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bağlantıyı sına' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sağlayıcıyı değiştir' })).toBeVisible();
  await noViolations(page);
  await noOverflow(page);

  await page.goto(run);
  await expect(page.getByRole('heading', { name: 'NVIDIA burada kullanılamıyor' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Çalıştır', exact: true })).toHaveCount(0);
  await noViolations(page);
  await noOverflow(page);

  await page.goto(review);
  await expect(page.locator('h1')).toHaveText('NVIDIA burada kullanılamıyor');
  await expect(page.getByRole('button', { name: /Yorum iste/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Başka sağlayıcı seç' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Anahtarı sil' }).click();
  await expect(page.locator('h1')).toHaveText('Bir de yapay zekâya sor');
  expect(await page.evaluate(() => localStorage.getItem('pt.key.nvidia'))).toBeNull();
  expect(sent).toEqual([]);
});

for (const nvidia of [true, false]) {
  test(`about describes NVIDIA when the relay is ${nvidia ? 'on' : 'off'}`, async ({ page }) => {
    await relay(page, nvidia);
    await page.goto('/about?lang=tr');
    const only = page.getByText('yalnızca uygulamayı kendi bilgisayarında çalıştırdığında kullanılabilir');
    await expect(only).toHaveCount(nvidia ? 0 : 1);
    await expect(page.getByRole('link', { name: 'NVIDIA: anahtar sayfası' })).toHaveCount(nvidia ? 1 : 0);
    await expect(page.getByRole('link', { name: 'Groq: anahtar sayfası' })).toBeVisible();
    await noViolations(page);
    await noOverflow(page);
  });
}

test('OpenRouter: a long list can be searched', async ({ page }) => {
  await relay(page, true);
  await page.route('https://openrouter.ai/**', (route) => route.request().url().endsWith('/key')
    ? route.fulfill({ headers: CORS, json: { data: {} } })
    : models(route, ...Array.from({ length: 40 }, (_, i) => `vendor/model-${String(i).padStart(2, '0')}`)));
  await page.goto('/settings?lang=en');
  await page.getByRole('button', { name: 'Add a key' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'OpenRouter' }).check();
  await dialog.getByLabel('API key').fill(KEY);
  await dialog.getByRole('button', { name: 'Connect' }).click();
  const search = dialog.getByLabel('Search the models');
  await expect(search).toBeFocused();
  await search.fill('model-3');
  await expect(dialog.getByRole('status').filter({ hasText: 'Models that match: 10' })).toBeVisible();
  const select = dialog.getByLabel('Model', { exact: true });
  await expect(select.locator('option')).toHaveCount(11);
  await select.selectOption('vendor/model-31');
  await search.fill('zzz');
  await expect(select).toHaveValue('vendor/model-31');
  await search.press('Enter');
  await expect(dialog).toBeVisible();
  await noViolations(page);
  await noOverflow(page);
  await dialog.getByRole('button', { name: 'Use this model' }).click();
  await expect(page.getByText('OpenRouter is connected')).toBeVisible();
});

test('own server without a key: connect, ask, run', async ({ page }) => {
  const sent: Record<string, string>[] = [];
  let listed = 0;
  await page.route('http://localhost:8000/**', (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    sent.push(request.headers());
    if (request.method() === 'GET') return (listed++, models(route, 'my-model'));
    const body = request.postDataJSON() as Record<string, unknown>;
    expect(Object.keys(body)).not.toContain('max_tokens');
    return answer(route, 'system' === (body.messages as { role: string }[])[0]!.role ? reviewJson() : 'Yerel cevap');
  });
  await seed(page, one());
  await page.goto(review);
  await page.getByRole('button', { name: 'Anahtar ekle' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Kendi sunucun' }).check();
  await expect(dialog.getByRole('link')).toHaveCount(0);
  await expect(dialog).not.toContainText('ücret');
  await dialog.getByRole('button', { name: 'Bağlan' }).click();
  await expect(dialog).toContainText('Sunucunun adresini yaz.');
  const address = dialog.getByLabel('Sunucunun adresi');
  await expect(address).toHaveAttribute('placeholder', SERVER);
  await address.fill('ftp://x');
  await dialog.getByRole('button', { name: 'Bağlan' }).click();
  await expect(dialog).toContainText('Bu adres kullanılamıyor');
  await noViolations(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });

  await address.fill('localhost:8000');
  await dialog.getByRole('button', { name: 'Bağlan' }).click();
  await expect(dialog).toContainText('Sunucun yanıt verdi.');
  await expect(dialog.getByLabel('Model', { exact: true })).toHaveValue('my-model');
  await dialog.getByRole('button', { name: 'Bu modeli kullan' }).click();
  expect(listed).toBe(1);

  await expect(page.getByText(`kendi sunucuna (${SERVER}) gider`)).toBeVisible();
  await expect(page.locator('main')).not.toContainText('ücret');
  await page.getByRole('button', { name: 'Yorum iste (Kendi sunucun)' }).click();
  await expect(page.getByText('Yorumu kendi sunucun yazdı (model: my-model).')).toBeVisible();
  await page.goto(run);
  await page.getByRole('button', { name: 'Çalıştır', exact: true }).click();
  await expect(page.getByText('Yerel cevap')).toBeVisible();
  await expect(page.getByText('Yeni bir istek gönderir.')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('ücret');
  await noViolations(page);
  await noOverflow(page);
  expect(sent.every((headers) => !('authorization' in headers))).toBe(true);
});

test('own server: the key follows its address, and neither is exported', async ({ page }) => {
  const clean = watchKey(page, (url) => url.startsWith(`${SERVER}/`));
  const other: (string | undefined)[] = [];
  await page.route('http://localhost:8000/**', (route) => models(route, 'a', 'b'));
  await page.route('http://127.0.0.1:11434/**', (route) => {
    if (route.request().method() !== 'OPTIONS') other.push(route.request().headers().authorization);
    return models(route, 'c', 'd');
  });
  await page.goto('/settings?lang=tr');
  const connect = async (server: string, key: string, button: string) => {
    await page.getByRole('button', { name: button }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('radio', { name: 'Kendi sunucun' }).check();
    await dialog.getByLabel('Sunucunun adresi').fill(server);
    await dialog.getByLabel('API anahtarı (isteğe bağlı)').fill(key);
    await dialog.getByRole('button', { name: 'Bağlan' }).click();
    return dialog;
  };
  let dialog = await connect(SERVER, KEY, 'Anahtar ekle');
  await dialog.getByLabel('Model', { exact: true }).selectOption('b');
  await dialog.getByRole('button', { name: 'Bu modeli kullan' }).click();
  await expect(page.getByText('Kendi sunucun bağlı')).toBeVisible();
  await expect(page.getByText('Anahtar Qx7p ile bitiyor')).toBeVisible();
  await expect(page.getByText(`Adres: ${SERVER}`)).toBeVisible();
  await noViolations(page);
  await noOverflow(page);
  await page.setViewportSize({ width: 1440, height: 900 });
  const file = await exported(page);
  expect(file).not.toContain('localhost');
  expect(file).not.toContain(KEY);

  // İçe aktarma adresi veya sağlayıcıyı değiştiremez.
  const hostile = JSON.parse(file) as { settings: Record<string, unknown> };
  hostile.settings.customServer = 'http://127.0.0.1:11434/v1';
  hostile.settings.ai = { provider: 'openai', model: 'x' };
  await page.locator('input[type=file]').setInputFiles({
    name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(hostile)),
  });
  await expect(page.getByText('Eklenen kayıt: 0.')).toBeVisible();
  await expect(page.getByText(`Adres: ${SERVER}`)).toBeVisible();

  dialog = await connect('http://127.0.0.1:11434/v1', '', 'Sağlayıcıyı değiştir');
  await expect(dialog.getByLabel('Model', { exact: true })).toHaveValue('');
  await page.keyboard.press('Escape');
  await expect(page.getByText('Sunucun kayıtlı, model seçilmedi')).toBeVisible();
  await expect(page.getByText('Anahtar kullanılmıyor')).toBeVisible();
  expect(other).toEqual([undefined]);
  expect(await page.evaluate(() => sessionStorage.getItem('pt.key.custom'))).toBeNull();

  await page.getByRole('button', { name: 'Tüm veriyi sil' }).click();
  await page.getByRole('button', { name: 'Hepsini sil' }).click();
  // Ayarlar silinince arayüz tarayıcı diline döner.
  await expect(page.getByRole('button', { name: /Add a key|Anahtar ekle/ })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('pt.settings')!) as object))
    .toMatchObject({ customServer: null, ai: null });
  clean();
});

test('own server that cannot be reached is explained, and can be removed', async ({ page }) => {
  await page.route('http://localhost:8000/**', (route) => route.abort('connectionrefused'));
  await page.goto('/settings?lang=en');
  await page.getByRole('button', { name: 'Add a key' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: 'Your own server' }).check();
  await dialog.getByLabel('Server address').fill(SERVER);
  await dialog.getByRole('button', { name: 'Connect' }).click();
  await expect(dialog).toContainText('Your server could not be reached');
  await expect(dialog).toContainText('CORS');
  // İzin verilmeyen bir adresi güvenlik ilkesi durdurur; aynı yardım gösterilir.
  await dialog.getByLabel('Server address').fill('http://192.0.2.1:8000');
  await dialog.getByRole('button', { name: 'Connect' }).click();
  await expect(dialog).toContainText('only servers on this computer can be reached');
  await page.keyboard.press('Escape');
  expect(await page.evaluate(() => localStorage.getItem('pt.settings') ?? '')).not.toContain('8000');

  await save(page, 'custom', '', 'm', SERVER);
  await page.reload();
  await expect(page.getByText('Your server is connected')).toBeVisible();
  await page.getByRole('button', { name: 'Remove the server' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove the server' }).click();
  await expect(page.getByText('The server was removed from this browser.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a key' })).toBeVisible();
});
