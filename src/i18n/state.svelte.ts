import type { UiLang } from './lang.ts';

let current = $state<UiLang>('en');
let listener: ((lang: UiLang) => void) | null = null;

/** Geçerli arayüz dili. Şablonda veya $derived içinde okununca değişime tepki verir. */
export function uiLang(): UiLang {
  return current;
}

/** Kullanıcının dil seçimi: ekrana uygulanır, ayara ve adrese yazılır. */
export function setLang(lang: UiLang): void {
  current = lang;
  listener?.(lang);
}

/** Yalnızca app: dili kalıcılaştırmadan uygular. */
export function applyLang(lang: UiLang): void {
  current = lang;
}

/** Yalnızca app: setLang çağrılarını kalıcılaştıran dinleyici. */
export function onLangChange(fn: (lang: UiLang) => void): void {
  listener = fn;
}

export function pick<T>(dictionary: { tr: T; en: T }): T {
  return dictionary[current];
}

const LOCALES: Record<UiLang, string> = { tr: 'tr-TR', en: 'en-US' };

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(LOCALES[current], options).format(value);
}

export function formatDate(value: number | Date, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  return new Intl.DateTimeFormat(LOCALES[current], options).format(value);
}
