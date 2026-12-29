import type { AppServices } from '../contracts/app.ts';
import type { Catalog } from '../contracts/content.ts';
import type { Settings } from '../contracts/data.ts';
import type { AppStore, OpenedStore } from '../contracts/store.ts';
import { createKeyVault } from '../ai/index.ts';
import { loadCatalog } from '../content/index.ts';
import { applyLang, langFromSearch, onLangChange, resolveLang } from '../i18n/index.ts';
import { defaultSettings, loadSettings, openStore, saveSettings } from '../storage/index.ts';
import { navigate, replaceLang } from './router.svelte.ts';

let settings = $state.raw<Settings>(defaultSettings());
let busy = $state(false);

export function isBusy(): boolean {
  return busy;
}

export function setBusy(value: boolean): void {
  busy = value;
}

/** Depolama engelliyse erişimin kendisi hata fırlatır. */
function webStorage(read: () => Storage): Storage | null {
  try {
    return read();
  } catch {
    return null;
  }
}

const browserLang = () => navigator.languages?.[0] ?? navigator.language;

function update(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  try {
    saveSettings(settings);
  } catch (error) {
    console.error(error);
  }
  if (patch.uiLang === undefined) return;
  applyLang(resolveLang('', patch.uiLang, browserLang()));
  if (new URLSearchParams(location.search).has('lang')) replaceLang(patch.uiLang);
}

/** Depo açılmadan önce, ilk çizimden önce çalışır. */
export function initSettings(): void {
  try {
    settings = loadSettings();
  } catch (error) {
    console.error(error);
  }
  applyLang(resolveLang(location.search, settings.uiLang, browserLang()));
  const fromUrl = langFromSearch(location.search);
  if (fromUrl !== null && fromUrl !== settings.uiLang) update({ uiLang: fromUrl });
  onLangChange((lang) => {
    update({ uiLang: lang });
    replaceLang(lang);
  });
}

function unavailableStore(): OpenedStore {
  const fail = () => Promise.reject(Object.assign(new Error('storage is unavailable'), { code: 'unavailable' }));
  const store: AppStore = {
    saveWarmup: fail, listWarmups: fail, saveAttempt: fail, getAttempt: fail, listAttempts: fail,
    deleteAttempt: fail, exportAll: fail, importAll: fail, clear: fail,
  };
  return { store, persistence: 'memory', reason: 'unavailable' };
}

export async function createServices(): Promise<AppServices> {
  let storage: OpenedStore;
  try {
    storage = await openStore();
  } catch (error) {
    console.error(error);
    storage = unavailableStore();
  }
  let catalog: Promise<Catalog> | null = null;
  return {
    storage,
    keys: createKeyVault(webStorage(() => sessionStorage), webStorage(() => localStorage)),
    settings: { get current() { return settings; }, update },
    // Başarısız yükleme saklanmaz; sonraki çağrı yeniden dener.
    catalog: () => (catalog ??= loadCatalog().catch((error: unknown) => {
      catalog = null;
      throw error;
    })),
    navigate,
    setBusy,
  };
}

export function currentSettings(): Settings {
  return settings;
}
