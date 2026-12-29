import type { ProviderId } from '../contracts/ai.ts';
import type { InputKind, Lang, Topic } from '../contracts/base.ts';
import type { Settings } from '../contracts/data.ts';

export const SETTINGS_KEY = 'pt.settings';

// Record<..> yazımı: sözleşmeye değer eklenirse burası tür hatası verir.
const keys = <K extends string>(r: Record<K, true>) => Object.keys(r) as K[];
export const LANGS = keys<Lang>({ tr: true, en: true });
export const TOPICS = keys<Topic>({ message: true, learn: true, plan: true, work: true, code: true });
export const INPUT_KINDS = keys<InputKind>({ physical: true, touch: true });
export const PROVIDERS = keys<ProviderId>({
  anthropic: true, openai: true, google: true, nvidia: true, openrouter: true, groq: true, mistral: true, custom: true,
});
export const THEMES = keys<Settings['theme']>({ system: true, light: true, dark: true });

export function defaultSettings(): Settings {
  return { uiLang: null, textLang: null, theme: 'system', topic: 'any', skipWarmup: false, ai: null, customServer: null };
}

const field = (source: unknown, key: string): unknown =>
  typeof source === 'object' && source !== null && Object.hasOwn(source, key)
    ? (source as Record<string, unknown>)[key]
    : undefined;

/** Yalnız yazıldığı biçimde saklanmış http(s) adresi: kimlik bilgisi, sorgu ve parça yok. */
function serverAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    const web = url.protocol === 'http:' || url.protocol === 'https:';
    return web && value === url.origin + url.pathname.replace(/\/+$/, '') ? value : null;
  } catch {
    return null;
  }
}

/** Yalnızca bilinen alanları alır; bozuk olan varsayılana düşer. */
export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  const pick = <T>(key: string, allowed: readonly T[], fallback: T): T => {
    const value = field(raw, key) as T;
    return allowed.includes(value) ? value : fallback;
  };
  const ai = field(raw, 'ai');
  const provider = field(ai, 'provider') as ProviderId;
  const model = field(ai, 'model');
  return {
    uiLang: pick<Settings['uiLang']>('uiLang', [...LANGS, null], d.uiLang),
    textLang: pick<Settings['textLang']>('textLang', [...LANGS, null], d.textLang),
    theme: pick('theme', THEMES, d.theme),
    topic: pick<Settings['topic']>('topic', ['any', ...TOPICS], d.topic),
    skipWarmup: pick('skipWarmup', [true, false], d.skipWarmup),
    ai: PROVIDERS.includes(provider) && typeof model === 'string' ? { provider, model } : null,
    customServer: serverAddress(field(raw, 'customServer')),
  };
}

export function loadSettings(): Settings {
  try {
    return sanitizeSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null'));
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(s: Settings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ v: 1, ...sanitizeSettings(s) }));
    return true;
  } catch {
    return false;
  }
}
