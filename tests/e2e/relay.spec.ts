// NVIDIA geçidi, gerçek container'a karşı. Geçit yollarına NVIDIA'ya gidecek istek yalnızca sahte sunucu varken
// atılır: container NVIDIA_UPSTREAM=http://host.docker.internal:<port> ile, testler RELAY_FAKE_PORT=<port> ile
// başlatılır. RELAY_CONTAINER=<ad> verilirse container günlüğü de denetlenir.
import { execFileSync } from 'node:child_process';
import http, { type IncomingHttpHeaders, type Server } from 'node:http';
import { expect, test, type APIRequestContext } from '@playwright/test';

const PORT = Number(process.env.RELAY_FAKE_PORT ?? 0);
const CONTAINER = process.env.RELAY_CONTAINER;
const KEY = 'nvapi-e2e-SECRET-not-a-real-key';
const TEXT = 'gizli-metin-e2e';
const CHAT = '/relay/nvidia/v1/chat/completions';
const MODELS = '/relay/nvidia/v1/models';

const relayOn = async (request: APIRequestContext) =>
  ((await (await request.get('/relay/status')).json()) as { nvidia: boolean }).nvidia;

test('the status is small, fresh JSON', async ({ request }) => {
  const response = await request.get('/relay/status');
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(response.headers()['content-type']).toContain('application/json');
  expect(Object.keys((await response.json()) as object)).toEqual(['nvidia']);
});

test('nothing else under /relay exists, and other sites are refused', async ({ request }) => {
  for (const path of ['/relay', '/relay/', '/relay/nvidia', '/relay/nvidia/v1/embeddings', `${MODELS}/`, '/relay/x']) {
    expect((await request.get(path)).status(), path).toBe(404);
  }
  expect((await request.post(MODELS)).status()).toBe(404);
  expect((await request.get(CHAT)).status()).toBe(404);
  const status = (await relayOn(request)) ? 403 : 404;
  for (const site of ['cross-site', 'same-site', 'none']) {
    const response = await request.get(MODELS, { headers: { 'sec-fetch-site': site } });
    expect(response.status(), site).toBe(status);
  }
});

test('the content security policy allows the providers and this computer', async ({ request }) => {
  const csp = (await request.get('/')).headers()['content-security-policy']!;
  for (const source of [
    'https://openrouter.ai', 'https://api.groq.com', 'https://api.mistral.ai', 'http://localhost:*', 'http://127.0.0.1:*',
  ]) expect(csp).toContain(source);
  expect(csp).not.toContain('nvidia');
});

test.describe('with a fake upstream', () => {
  test.skip(!PORT, 'RELAY_FAKE_PORT is not set');
  test.skip(({ browserName }) => browserName !== 'chromium', 'one upstream port is shared');
  test.describe.configure({ mode: 'serial' });

  interface Seen { url: string; method: string; headers: IncomingHttpHeaders; body: string; aborted: boolean }
  const seen: Seen[] = [];
  let upstream: Server;

  test.beforeAll(async () => {
    upstream = http.createServer((req, res) => {
      let body = '';
      req.on('data', (chunk) => (body += chunk));
      req.on('end', () => {
        const entry: Seen = { url: req.url!, method: req.method!, headers: req.headers, body, aborted: false };
        seen.push(entry);
        if (req.method === 'GET') {
          res.writeHead(200, { 'content-type': 'application/json', 'set-cookie': 'tracker=1', 'cache-control': 'max-age=9' });
          res.end(JSON.stringify({ data: [{ id: 'fake/model-a' }, { id: 'fake/model-b' }] }));
          return;
        }
        res.writeHead(200, { 'content-type': 'text/event-stream' });
        let sent = 0;
        const timer = setInterval(() => {
          const finish = ++sent === 5;
          res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: `p${sent} ` }, finish_reason: finish ? 'stop' : null }] })}\n\n`);
          if (finish) {
            clearInterval(timer);
            res.end('data: [DONE]\n\n');
          }
        }, 300);
        res.on('close', () => {
          clearInterval(timer);
          entry.aborted = !res.writableFinished;
        });
      });
    });
    await new Promise<void>((resolve) => upstream.listen(PORT, '0.0.0.0', resolve));
  });

  test.afterAll(async () => {
    upstream.closeAllConnections();
    await new Promise((resolve) => upstream.close(resolve));
  });

  test('switched off, nothing goes upstream', async ({ request, page }) => {
    test.skip(await relayOn(request), 'the relay is on in this container');
    const auth = { authorization: `Bearer ${KEY}` };
    expect((await request.get(MODELS, { headers: auth })).status()).toBe(404);
    expect((await request.post(CHAT, { headers: auth, data: { prompt: TEXT } })).status()).toBe(404);
    await page.goto('/?lang=tr');
    expect(await page.evaluate(async (url) => (await fetch(url)).status, MODELS)).toBe(404);
    expect(seen).toHaveLength(0);
  });

  test('forwards only what is needed and answers without cookies or caching', async ({ request }) => {
    test.skip(!(await relayOn(request)), 'the relay is off in this container');
    const response = await request.get(`${MODELS}?leak=1`, {
      headers: {
        authorization: `Bearer ${KEY}`, cookie: 'session=1', referer: 'http://example.test/private',
        origin: 'http://example.test', 'x-forwarded-for': '203.0.113.9', 'x-custom': '1', 'sec-ch-ua': 'browser',
        'accept-language': 'tr-TR', 'sec-fetch-site': 'same-origin',
      },
    });
    expect(response.status()).toBe(200);
    expect(response.headers()['set-cookie']).toBeUndefined();
    expect(response.headers()['cache-control']).toBe('no-store');
    const got = seen.at(-1)!;
    expect(got.url).toBe('/v1/models');
    expect(got.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(got.headers['user-agent']).toBe('prompt-typing-relay');
    expect(Object.keys(got.headers).sort()).toEqual(['accept', 'authorization', 'host', 'user-agent']);
    expect(got.headers.host).toBe(`host.docker.internal:${PORT}`);
  });

  test('streams as the answer arrives', async ({ baseURL, request }) => {
    test.skip(!(await relayOn(request)), 'the relay is off in this container');
    const at: number[] = [];
    await new Promise<void>((resolve, reject) => {
      const req = http.request(new URL(CHAT, baseURL), {
        method: 'POST', headers: { 'accept-encoding': 'gzip', 'content-type': 'application/json' },
      }, (res) => {
        expect(res.headers['content-encoding']).toBeUndefined();
        res.on('data', () => at.push(Date.now()));
        res.on('end', resolve);
      });
      req.on('error', reject);
      req.end(JSON.stringify({ prompt: TEXT }));
    });
    expect(at.length).toBeGreaterThanOrEqual(4);
    expect(at.at(-1)! - at[0]!).toBeGreaterThan(800);
  });

  test('stops the upstream request when the browser gives up', async ({ page, request }) => {
    test.skip(!(await relayOn(request)), 'the relay is off in this container');
    await page.goto('/?lang=tr');
    await page.evaluate(async (url) => {
      const abort = new AbortController();
      const response = await fetch(url, { method: 'POST', body: '{}', signal: abort.signal });
      await response.body!.getReader().read();
      abort.abort();
    }, CHAT);
    await expect.poll(() => seen.at(-1)!.aborted).toBe(true);
  });

  test('refuses a large body and other sites before the upstream', async ({ request }) => {
    test.skip(!(await relayOn(request)), 'the relay is off in this container');
    const before = seen.length;
    const large = await request.post(CHAT, { data: Buffer.alloc(300_000, 'a') });
    expect(large.status()).toBe(413);
    const foreign = await request.post(CHAT, { headers: { 'sec-fetch-site': 'cross-site' }, data: '{}' });
    expect(foreign.status()).toBe(403);
    expect(seen.length).toBe(before);
  });

  test('works from the app itself under its real policy', async ({ page, request }) => {
    test.skip(!(await relayOn(request)), 'the relay is off in this container');
    await page.goto('/settings?lang=tr');
    await page.getByRole('button', { name: 'Anahtar ekle' }).click();
    await page.getByRole('radio', { name: 'NVIDIA' }).check();
    await page.getByLabel('API anahtarı').fill(KEY);
    await page.getByRole('button', { name: 'Bağlan' }).click();
    await page.getByRole('dialog').getByLabel('Model', { exact: true }).selectOption('fake/model-b');
    await page.getByRole('button', { name: 'Bu modeli kullan' }).click();
    await expect(page.getByText('NVIDIA bağlı')).toBeVisible();
    expect(seen.at(-1)!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(seen.at(-1)!.headers.cookie).toBeUndefined();
  });

  test('leaves nothing about the requests in the container log', async () => {
    test.skip(!CONTAINER, 'RELAY_CONTAINER is not set');
    upstream.closeAllConnections();
    const logs = execFileSync('docker', ['logs', CONTAINER!], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    for (const secret of [KEY, TEXT, 'leak=1', '/relay/', '/v1/']) expect(logs).not.toContain(secret);
  });
});
