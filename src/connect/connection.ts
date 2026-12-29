import { isAiError, loadAiClient, PROVIDERS } from '../ai/index.ts';
import type { AiClient, AiErrorCode, AiModel, KeyLifetime, KeyVault, ProviderId } from '../contracts/ai.ts';
import type { AppServices } from '../contracts/app.ts';
import { textPath } from './providers.ts';
import { loadRelayStatus } from './relay.svelte.ts';

export type ConnectionState =
  | { status: 'none' }
  | { status: 'needs-model'; provider: ProviderId }
  | { status: 'ready'; provider: ProviderId; model: string };

type Services = Pick<AppServices, 'settings' | 'keys'>;
type StoredKey = { key: string; lifetime: KeyLifetime };

/**
 * Kendi sunucusunun anahtarı adresiyle birlikte saklanır ("adres anahtar"): adres başka bir sekmede
 * değişmiş olsa bile eski anahtar yeni sunucuya gitmez.
 */
export function storedKey({ settings, keys }: Services, provider: ProviderId): StoredKey | null {
  const stored = keys.get(provider);
  if (!stored || provider !== 'custom') return stored;
  const [address, key] = stored.key.split(' ');
  return key && address === settings.current.customServer ? { ...stored, key } : null;
}

/** Anahtarsız da bağlı sayılan tek sağlayıcı kendi sunucusudur. */
const usable = (services: Services, provider: ProviderId): boolean =>
  provider === 'custom' ? Boolean(services.settings.current.customServer) : services.keys.get(provider) !== null;

export function connectionState(services: Services): ConnectionState {
  const ai = services.settings.current.ai;
  if (ai && ai.model !== '' && usable(services, ai.provider)) return { status: 'ready', ...ai };
  const stored = [ai?.provider, ...PROVIDERS.map((p) => p.id)].find((id) => id && usable(services, id));
  return stored ? { status: 'needs-model', provider: stored } : { status: 'none' };
}

/** Kayıtlı anahtar ve adresle istemci. */
export const storedClient = (
  services: Services, provider: ProviderId, load: typeof loadAiClient = loadAiClient,
): Promise<AiClient> =>
  load(provider, storedKey(services, provider)?.key ?? '', { baseUrl: services.settings.current.customServer });

/** Bağlantı hazır değilse veya sağlayıcı bu sunucuda kapalıysa null. */
export async function connectedClient(
  services: Services,
  load: typeof loadAiClient = loadAiClient,
  relay: () => Promise<boolean> = loadRelayStatus,
): Promise<{ client: AiClient; model: string } | null> {
  const state = connectionState(services);
  if (state.status !== 'ready') return null;
  if (textPath(state.provider) === 'relay' && !(await relay())) return null;
  return { client: await storedClient(services, state.provider, load), model: state.model };
}

export type KeyCheck =
  | { ok: true; models: readonly AiModel[] }
  | { ok: false; code: AiErrorCode; retryAfterMs: number | null };

interface KeyAttempt { provider: ProviderId; key: string; lifetime: KeyLifetime; baseUrl?: string | null }

/**
 * Anahtarı model listesiyle sınar; yalnızca başarılı olursa kasaya yazar. Asla fırlatmaz.
 * NVIDIA'da liste anahtarı sınamaz.
 */
export async function checkKey(
  { provider, key, lifetime, baseUrl = null }: KeyAttempt,
  vault: KeyVault,
  signal: AbortSignal,
  load: typeof loadAiClient = loadAiClient,
): Promise<KeyCheck> {
  const failed = (code: AiErrorCode, retryAfterMs: number | null = null): KeyCheck => ({ ok: false, code, retryAfterMs });
  try {
    const client = await load(provider, key, { baseUrl });
    const models = await client.listModels(signal);
    if (signal.aborted) return failed('cancelled');
    if (models.length === 0) return failed('no-access');
    const clean = key.trim();
    // Anahtarsız yeniden bağlanmak eskisini siler.
    vault.set(provider, provider === 'custom' && clean !== '' ? `${baseUrl} ${clean}` : clean, lifetime);
    return { ok: true, models };
  } catch (error) {
    if (signal.aborted) return failed('cancelled');
    // Hata günlüğe yazılmaz: anahtarı yankılayabilir.
    return isAiError(error) ? failed(error.code, error.retryAfterMs) : failed('unknown');
  }
}

/** Bağlanılan adresi saklar; adres değiştiyse eski sunucuda seçilen model geçersizdir. */
export function rememberServer({ settings }: Services, address: string): void {
  const { ai, customServer } = settings.current;
  const stale = address !== customServer && ai?.provider === 'custom';
  settings.update({ customServer: address, ...(stale ? { ai: null } : {}) });
}
