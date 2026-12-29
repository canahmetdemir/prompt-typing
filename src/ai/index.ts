import type { AiClient, ProviderId } from '../contracts/ai.ts';
import { cleanKey } from './vault.ts';

export { isAiError } from './errors.ts';
export { PROVIDERS, type ProviderInfo } from './providers.ts';
export { normalizeServerUrl } from './server-url.ts';
export { buildCopyText, buildReviewRequest, parseReview } from './review.ts';
export { createKeyVault } from './vault.ts';

export async function loadAiClient(
  provider: ProviderId,
  key: string,
  { baseUrl = null, fetch: fetchFn = (input, init) => fetch(input, init) }: {
    /** Yalnız `custom`: kullanıcının sunucusunun kök adresi. */
    baseUrl?: string | null;
    // Tarayıcıda fetch, window'dan koparılıp çağrılamaz.
    fetch?: typeof fetch;
  } = {},
): Promise<AiClient> {
  const { createClient } = await import('./client.ts');
  return createClient(provider, cleanKey(key), fetchFn, baseUrl);
}
