import type { KeyVault } from './ai.ts';
import type { Settings } from './data.ts';
import type { Catalog } from './content.ts';
import type { OpenedStore } from './store.ts';

export interface AppServices {
  storage: OpenedStore;
  keys: KeyVault;
  settings: { readonly current: Settings; update(patch: Partial<Settings>): void }; // runes
  catalog: () => Promise<Catalog>;
  navigate: (path: string) => void;
  /** Yazma veya yapay zekâ yanıtı sürerken true; güncelleme bunu bekler. */
  setBusy: (busy: boolean) => void;
}

/** `features/<name>/index.ts` varsayılan bileşeninin prop'ları. */
export interface ScreenProps { services: AppServices; params: Record<string, string> }
