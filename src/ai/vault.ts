import type { KeyLifetime, KeyVault, ProviderId } from '../contracts/ai.ts';
import { PROVIDERS } from './providers.ts';

const name = (provider: ProviderId) => `pt.key.${provider}`;

/** Yapıştırmayla gelen boşluk ve görünmez karakterleri atar. */
export const cleanKey = (key: string): string => key.replace(/[\u200B-\u200D\u2060]/g, '').trim();

export function createKeyVault(tab: Storage | null, device: Storage | null): KeyVault {
  const places: readonly (readonly [KeyLifetime, Storage | null])[] = [['tab', tab], ['device', device]];

  // Gizli modda veya depolama kapalıyken her erişim fırlatabilir.
  const attempt = <T>(action: () => T): T | null => {
    try {
      return action();
    } catch {
      return null;
    }
  };

  const forget = (provider: ProviderId) => {
    for (const [, storage] of places) attempt(() => storage?.removeItem(name(provider)));
  };

  return {
    get(provider) {
      for (const [lifetime, storage] of places) {
        const key = attempt(() => storage?.getItem(name(provider)));
        if (key) return { key, lifetime };
      }
      return null;
    },
    set(provider, key, lifetime) {
      forget(provider);
      const clean = cleanKey(key);
      if (clean) attempt(() => (lifetime === 'tab' ? tab : device)?.setItem(name(provider), clean));
    },
    forget,
    forgetAll() {
      for (const { id } of PROVIDERS) forget(id);
    },
  };
}
