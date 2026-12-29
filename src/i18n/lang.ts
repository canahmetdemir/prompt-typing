export type UiLang = 'tr' | 'en';

export function isUiLang(value: unknown): value is UiLang {
  return value === 'tr' || value === 'en';
}

export function langFromSearch(search: string): UiLang | null {
  const value = new URLSearchParams(search).get('lang');
  return isUiLang(value) ? value : null;
}

/** Öncelik: geçerli ?lang, kayıtlı ayar, tarayıcı dili. public/theme-init.js aynı kuralı uygular. */
export function resolveLang(search: string, saved: unknown, browserLang: string | undefined): UiLang {
  return langFromSearch(search) ?? (isUiLang(saved) ? saved : /^tr/i.test(browserLang ?? '') ? 'tr' : 'en');
}
