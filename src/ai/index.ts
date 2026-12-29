import type { AiClient, ProviderId } from '../contracts/ai.ts';
import { cleanKey } from './vault.ts';

export { isAiError } from './errors.ts';
export { PROVIDERS, type ProviderInfo } from './providers.ts';
export { buildCopyText, buildReviewRequest, parseReview } from './review.ts';
export { createKeyVault } from './vault.ts';

export async function loadAiClient(
  provider: ProviderId,
  key: string,
  // Tarayıcıda fetch, window'dan koparılıp çağrılamaz.
  fetchFn: typeof fetch = (input, init) => fetch(input, init),
): Promise<AiClient> {
  const { createClient } = await import('./client.ts');
  return createClient(provider, cleanKey(key), fetchFn);
}
