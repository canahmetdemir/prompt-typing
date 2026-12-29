import { describe, expect, it, vi } from 'vitest';
import { createKeyVault, loadAiClient } from '../ai/index.ts';
import type { AiClient, AiError, AiErrorCode } from '../contracts/ai.ts';
import type { Settings } from '../contracts/data.ts';
import { applyLang } from '../i18n/index.ts';
import { checkKey, connectedClient, connectionState } from './connection.ts';
import { aiErrorMessage } from './errors.ts';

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
    return { keys: vault(), settings: { current: { ai } as Settings, update: () => {} } };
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

describe('aiErrorMessage', () => {
  const CODES: Record<AiErrorCode, true> = {
    'invalid-key': true, 'no-access': true, quota: true, 'rate-limit': true, overloaded: true, 'model-not-found': true,
    refused: true, offline: true, network: true, cancelled: true, 'bad-response': true, unknown: true,
  };

  it.each(['tr', 'en'] as const)('has text for every code in %s', (lang) => {
    applyLang(lang);
    for (const code of Object.keys(CODES) as AiErrorCode[]) {
      const { title, body } = aiErrorMessage(code, 'Claude');
      expect(title && body, code).toBeTruthy();
    }
    expect(aiErrorMessage('rate-limit', 'Claude', 19_200).body).toContain('20');
    applyLang('en');
  });
});
