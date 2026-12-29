import { isAiError, loadAiClient, PROVIDERS } from '../ai/index.ts';
import type { AiClient, AiErrorCode, AiModel, KeyLifetime, KeyVault, ProviderId } from '../contracts/ai.ts';
import type { AppServices } from '../contracts/app.ts';

export type ConnectionState =
  | { status: 'none' }
  | { status: 'needs-model'; provider: ProviderId }
  | { status: 'ready'; provider: ProviderId; model: string };

export function connectionState({ settings, keys }: Pick<AppServices, 'settings' | 'keys'>): ConnectionState {
  const ai = settings.current.ai;
  if (ai && ai.model !== '' && keys.get(ai.provider)) return { status: 'ready', ...ai };
  const stored = [ai?.provider, ...PROVIDERS.map((p) => p.id)].find((id) => id && keys.get(id));
  return stored ? { status: 'needs-model', provider: stored } : { status: 'none' };
}

/** Bağlantı hazır değilse null. */
export async function connectedClient(
  services: Pick<AppServices, 'settings' | 'keys'>,
  load: typeof loadAiClient = loadAiClient,
): Promise<{ client: AiClient; model: string } | null> {
  const state = connectionState(services);
  if (state.status !== 'ready') return null;
  const stored = services.keys.get(state.provider);
  return stored && { client: await load(state.provider, stored.key), model: state.model };
}

export type KeyCheck =
  | { ok: true; models: readonly AiModel[] }
  | { ok: false; code: AiErrorCode; retryAfterMs: number | null };

interface KeyAttempt { provider: ProviderId; key: string; lifetime: KeyLifetime }

/** Anahtarı model listesiyle sınar; yalnızca başarılı olursa kasaya yazar. Asla fırlatmaz. */
export async function checkKey(
  { provider, key, lifetime }: KeyAttempt,
  vault: KeyVault,
  signal: AbortSignal,
  load: typeof loadAiClient = loadAiClient,
): Promise<KeyCheck> {
  const failed = (code: AiErrorCode, retryAfterMs: number | null = null): KeyCheck => ({ ok: false, code, retryAfterMs });
  try {
    const client = await load(provider, key);
    const models = await client.listModels(signal);
    if (signal.aborted) return failed('cancelled');
    if (models.length === 0) return failed('no-access');
    vault.set(provider, key, lifetime);
    return { ok: true, models };
  } catch (error) {
    if (signal.aborted) return failed('cancelled');
    // Hata günlüğe yazılmaz: anahtarı yankılayabilir.
    return isAiError(error) ? failed(error.code, error.retryAfterMs) : failed('unknown');
  }
}
