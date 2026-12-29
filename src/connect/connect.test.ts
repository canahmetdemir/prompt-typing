import { describe, expect, it, vi } from 'vitest';
import { createKeyVault, loadAiClient } from '../ai/index.ts';
import type { AiClient, AiError, AiErrorCode } from '../contracts/ai.ts';
import type { Settings } from '../contracts/data.ts';
import { applyLang } from '../i18n/index.ts';
import { checkKey, connectedClient, connectionState, rememberServer, storedKey } from './connection.ts';
import { aiErrorMessage } from './errors.ts';
import { filterModels } from './models.ts';
import { readRelayStatus } from './relay.svelte.ts';

function memory(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, v),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
    key: () => null,
    get length() { return map.size; },
  };
}

const vault = () => createKeyVault(memory(), memory());
const KEY = 'test-not-a-real-key';
const attempt = { provider: 'anthropic', key: KEY, lifetime: 'tab' } as const;

function loader(listModels: AiClient['listModels']): typeof loadAiClient {
  return async (provider) => ({ provider, listModels, stream: () => { throw new Error('unused'); } });
}

const aiError = (code: AiErrorCode): AiError =>
  Object.assign(new Error(`ai:${code}`), { name: 'AiError', code, retryAfterMs: null });

describe('checkKey', () => {
  it('stores the key only after the model list arrives', async () => {
    const keys = vault();
    const models = [{ id: 'm1', label: 'M1' }];
    const result = await checkKey(attempt, keys, new AbortController().signal, loader(async () => models));
    expect(result).toEqual({ ok: true, models });
    expect(keys.get('anthropic')).toEqual({ key: KEY, lifetime: 'tab' });
  });

  it('stores nothing for an invalid key and never logs it', async () => {
    const keys = vault();
    const log = vi.spyOn(console, 'error');
    const result = await checkKey(attempt, keys, new AbortController().signal,
      loader(async () => { throw aiError('invalid-key'); }));
    expect(result).toEqual({ ok: false, code: 'invalid-key', retryAfterMs: null });
    expect(keys.get('anthropic')).toBeNull();
    expect(log).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain(KEY);
  });

  it('stores nothing when cancelled, even if the list still arrives', async () => {
    const keys = vault();
    const controller = new AbortController();
    const result = await checkKey(attempt, keys, controller.signal, loader(async () => {
      controller.abort();
      return [{ id: 'm1', label: 'M1' }];
    }));
    expect(result).toMatchObject({ ok: false, code: 'cancelled' });
    expect(keys.get('anthropic')).toBeNull();
  });

  it('treats an empty list and a foreign error as failures', async () => {
    const keys = vault();
    const signal = new AbortController().signal;
    expect(await checkKey(attempt, keys, signal, loader(async () => []))).toMatchObject({ code: 'no-access' });
    expect(await checkKey(attempt, keys, signal, loader(async () => { throw new Error(KEY); })))
      .toEqual({ ok: false, code: 'unknown', retryAfterMs: null });
    expect(keys.get('anthropic')).toBeNull();
  });
});

describe('connection state', () => {
  function services(ai: Settings['ai']) {
    const settings = {
      current: { ai, customServer: null } as Settings,
      update: (patch: Partial<Settings>) => void (settings.current = { ...settings.current, ...patch }),
    };
    return { keys: vault(), settings };
  }

  it('is none, needs-model or ready', async () => {
    const none = services(null);
    expect(connectionState(none)).toEqual({ status: 'none' });
    none.keys.set('google', KEY, 'device');
    expect(connectionState(none)).toEqual({ status: 'needs-model', provider: 'google' });

    const chosen = services({ provider: 'openai', model: 'm1' });
    expect(connectionState(chosen)).toEqual({ status: 'none' });
    expect(await connectedClient(chosen)).toBeNull();
    chosen.keys.set('openai', KEY, 'tab');
    expect(connectionState(chosen)).toEqual({ status: 'ready', provider: 'openai', model: 'm1' });
    const connected = await connectedClient(chosen, loader(async () => []));
    expect(connected).toMatchObject({ model: 'm1', client: { provider: 'openai' } });
  });
});

describe('own server', () => {
  const A = 'http://localhost:8000/v1';
  const B = 'http://localhost:11434/v1';
  const list = loader(async () => [{ id: 'm1', label: 'M1' }]);
  const signal = () => new AbortController().signal;

  function services(ai: Settings['ai'] = null) {
    const settings = {
      current: { ai, customServer: null } as Settings,
      update: (patch: Partial<Settings>) => void (settings.current = { ...settings.current, ...patch }),
    };
    return { keys: vault(), settings };
  }

  it('counts as connected without a key', () => {
    const s = services({ provider: 'custom', model: 'm1' });
    expect(connectionState(s)).toEqual({ status: 'none' });
    s.settings.update({ customServer: A });
    expect(connectionState(s)).toEqual({ status: 'ready', provider: 'custom', model: 'm1' });
  });

  it('never gives a key to another address', async () => {
    const s = services({ provider: 'custom', model: 'm1' });
    await checkKey({ provider: 'custom', key: KEY, lifetime: 'tab', baseUrl: A }, s.keys, signal(), list);
    rememberServer(s, A);
    expect(storedKey(s, 'custom')).toEqual({ key: KEY, lifetime: 'tab' });
    // Adres başka bir sekmede değişmiş gibi.
    s.settings.update({ customServer: B });
    expect(storedKey(s, 'custom')).toBeNull();
  });

  it('forgets the old key and model when the address changes', async () => {
    const s = services();
    await checkKey({ provider: 'custom', key: KEY, lifetime: 'device', baseUrl: A }, s.keys, signal(), list);
    rememberServer(s, A);
    s.settings.update({ ai: { provider: 'custom', model: 'm1' } });
    await checkKey({ provider: 'custom', key: '', lifetime: 'tab', baseUrl: B }, s.keys, signal(), list);
    rememberServer(s, B);
    expect(s.keys.get('custom')).toBeNull();
    expect(s.settings.current).toMatchObject({ customServer: B, ai: null });
  });
});

describe('NVIDIA relay', () => {
  const reply = (body: string, status = 200) => (async () => new Response(body, { status })) as typeof fetch;

  it.each<[string, typeof fetch, boolean]>([
    ['on', reply('{"nvidia":true}'), true],
    ['off', reply('{"nvidia":false}'), false],
    ['the app page', reply('<!doctype html>'), false],
    ['an error', reply('{"nvidia":true}', 404), false],
    ['no answer', (async () => { throw new TypeError('down'); }) as typeof fetch, false],
    ['another shape', reply('null'), false],
  ])('reads %s', async (_, fetchFn, expected) => {
    expect(await readRelayStatus(fetchFn)).toBe(expected);
  });

  it('makes no client for a saved NVIDIA connection while the relay is off', async () => {
    const keys = vault();
    keys.set('nvidia', KEY, 'device');
    const settings = { current: { ai: { provider: 'nvidia', model: 'm1' } } as Settings, update: () => {} };
    const load = vi.fn(loader(async () => []));
    expect(await connectedClient({ keys, settings }, load, async () => false)).toBeNull();
    expect(load).not.toHaveBeenCalled();
    expect(await connectedClient({ keys, settings }, load, async () => true)).not.toBeNull();
  });
});

describe('filterModels', () => {
  const models = [{ id: 'qwen/q4', label: 'Qwen 4' }, { id: 'z/glm', label: 'GLM Flash' }, { id: 'm/x', label: 'Mixtral' }];
  const found = (query: string, selected = '') => filterModels(models, query, selected).map((m) => m.id);

  it('matches every word in the name or id and keeps the selection', () => {
    expect(found('')).toHaveLength(3);
    expect(found('  GLM fla')).toEqual(['z/glm']);
    expect(found('qwen/')).toEqual(['qwen/q4']);
    expect(found('glm', 'm/x')).toEqual(['z/glm', 'm/x']);
    expect(found('nothing')).toEqual([]);
  });
});

describe('aiErrorMessage', () => {
  const CODES: Record<AiErrorCode, true> = {
    'invalid-key': true, 'no-access': true, quota: true, 'rate-limit': true, overloaded: true, 'model-not-found': true,
    refused: true, offline: true, network: true, cancelled: true, 'bad-response': true, unknown: true,
  };

  it.each(['tr', 'en'] as const)('has text for every code in %s', (lang) => {
    applyLang(lang);
    for (const code of Object.keys(CODES) as AiErrorCode[]) {
      const { title, body } = aiErrorMessage(code, 'anthropic');
      expect(title && body, code).toBeTruthy();
      expect(aiErrorMessage(code, 'custom').body, code).not.toMatch(/ücretlen|charged/);
    }
    expect(aiErrorMessage('rate-limit', 'anthropic', 19_200).body).toContain('20');
    applyLang('en');
  });
});
