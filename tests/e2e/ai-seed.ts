// ai, history, settings ve about testlerinin ortak hazırlığı. Gerçek anahtar ve dış istek yoktur.
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type Route } from '@playwright/test';

export const KEY = 'sk-ant-e2e-not-a-real-key-Zq9x';

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const PARCEL = 'Mağazaya bir e-posta yaz. On gün önce lamba sipariş ettim ve gelmedi. Kibar ama ciddi yaz.';
export const RESULT = 'Üç gün içinde gelmezse paramı geri istediğimi söyle.';

export function marks(text: string, kinds: readonly string[]) {
  const sentences = [...text.matchAll(/[^.!?]+[.!?]/g)].map((m) => {
    const lead = m[0].length - m[0].trimStart().length;
    return { start: m.index + lead, end: m.index + m[0].length };
  });
  return kinds.map((kind, i) => ({ ...sentences[i]!, kind }));
}

export function version(text: string, kinds: readonly string[] = [], extra: object = {}) {
  return {
    savedAt: 1000, text,
    stats: { firstKeyMs: 500, activeMs: 9000, typedChars: text.length, pastedChars: 0, deletedChars: 0, pauses: [] },
    marks: marks(text, kinds), review: null, output: null, ...extra,
  };
}

export function attempt(n: number, taskId: string, versions: object[], extra: object = {}) {
  const at = Date.now() - (100 - n) * 60_000;
  return { id: uuid(n), startedAt: at, updatedAt: at, taskId, taskRev: 1, lang: 'tr', draft: null, versions, ...extra };
}

export function warmup(n: number, netWpm: number) {
  return {
    id: uuid(500 + n), finishedAt: Date.now() - (100 - n) * 60_000, taskId: 'late-parcel', taskRev: 1,
    textHash: '0123456789abcdef', lang: 'tr', inputKind: 'physical', ineligible: [],
    analysis: {
      engineVersion: 1, durationMs: 60_000,
      counts: { target: 200, correct: 200, residual: 0, erasedWrong: 0, erasedCorrect: 0, inserted: 200, deleteActions: 0 },
      netWpm, rawWpm: netWpm, accuracy: 0.97, residualErrorRate: 0, correctedErrorRate: 0, rhythm: 70,
      words: [], coarseClock: false, issues: [],
    },
  };
}

export function exportFile(attempts: object[], warmups: object[] = []) {
  return JSON.stringify({
    format: 'prompt-typing', schemaVersion: 1, exportedAt: new Date().toISOString(),
    settings: { uiLang: 'tr', textLang: null, theme: 'system', topic: 'any', skipWarmup: false, ai: null },
    warmups, attempts,
  });
}

/** Veriyi uygulamanın kendi içe aktarmasıyla yükler. */
export async function seed(page: Page, attempts: object[], warmups: object[] = []) {
  await page.goto('/settings?lang=tr');
  await page.locator('input[type=file]').setInputFiles({
    name: 'seed.json', mimeType: 'application/json', buffer: Buffer.from(exportFile(attempts, warmups)),
  });
  await expect(page.getByText('Eklenen kayıt:')).toBeVisible();
}

export async function connect(page: Page, model = 'claude-test') {
  await page.evaluate(([key, model]) => {
    sessionStorage.setItem('pt.key.anthropic', key!);
    const settings = JSON.parse(localStorage.getItem('pt.settings') ?? '{}') as object;
    localStorage.setItem('pt.settings', JSON.stringify({ ...settings, v: 1, ai: { provider: 'anthropic', model } }));
  }, [KEY, model]);
}

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };

export const sse = (text: string, stop = 'end_turn') => ({
  status: 200,
  headers: { ...CORS, 'content-type': 'text/event-stream' },
  body: [
    { type: 'content_block_delta', delta: { type: 'text_delta', text } },
    { type: 'message_delta', delta: { stop_reason: stop } },
    { type: 'message_stop' },
  ].map((e) => `data: ${JSON.stringify(e)}\n\n`).join(''),
});

export const httpError = (status: number, type: string) => ({
  status,
  headers: { ...CORS, 'content-type': 'application/json' },
  body: JSON.stringify({ type: 'error', error: { type, message: `echo ${KEY}` } }),
});

export const modelList = (...ids: string[]) => ({
  status: 200,
  headers: { ...CORS, 'content-type': 'application/json' },
  body: JSON.stringify({ data: ids.map((id) => ({ id, display_name: id })), has_more: false }),
});

/** Anthropic'e giden istekleri sayar; yanıtı `reply` verir. */
export async function mockAi(page: Page, reply: (route: Route, n: number) => unknown) {
  const posts: { body: Record<string, unknown>; headers: Record<string, string> }[] = [];
  await page.route('https://api.anthropic.com/**', async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (request.method() === 'POST') posts.push({ body: request.postDataJSON(), headers: request.headers() });
    await reply(route, posts.length);
  });
  return posts;
}

export const reviewJson = (extra: object = {}) => JSON.stringify({
  headline: 'Paranı mı, yeni bir tarih mi istiyorsun?',
  tip: 'Sonucu tek cümleyle ekle.',
  understood: 'Geciken siparişin için mağazaya bir e-posta istiyorsun.',
  clear: [{ kind: 'context', text: 'Tarihler anlaşılıyor.' }],
  missing: [{ kind: 'result', text: 'Ne istediğin yok.' }, { kind: null, text: 'Sipariş numarası için yer bırak.' }],
  ...extra,
});

export async function stored(page: Page, store: 'attempts' | 'warmups') {
  return page.evaluate((name) => new Promise<unknown[]>((resolve, reject) => {
    const open = indexedDB.open('prompt-typing');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const all = open.result.transaction(name).objectStore(name).getAll();
      all.onsuccess = () => {
        open.result.close();
        resolve(all.result);
      };
    };
  }), store);
}

export async function noViolations(page: Page) {
  for (const colorScheme of ['light', 'dark'] as const) {
    // Azaltılmış hareket burada istenmez: WebKit'te renk değişimini iç içe öğelere kare kare yayar.
    await page.emulateMedia({ colorScheme });
    await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    // Pencerenin açılış animasyonu bitmeden kontrast ölçülmez.
    await expect.poll(() => page.evaluate(() => document.getAnimations()
      .filter((a) => a.playState === 'running' && a.effect!.getComputedTiming().iterations !== Infinity).length)).toBe(0);
    const result = await new AxeBuilder({ page }).analyze();
    expect(result.violations.map((v) => `${colorScheme} ${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  }
}

export async function noOverflow(page: Page) {
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  }
}
