export type Message = string | ((p: never) => string);
export type Widen<T> = { readonly [K in keyof T]: T[K] extends string ? string : T[K] };
export function defineMessages<const T extends Record<string, Message>>(
  tr: T, en: NoInfer<Widen<T>>): { tr: Widen<T>; en: Widen<T> } {
  return { tr: tr as Widen<T>, en };
}

export { isUiLang, langFromSearch, resolveLang, type UiLang } from './lang.ts';
export { applyLang, formatDate, formatNumber, onLangChange, pick, setLang, uiLang } from './state.svelte.ts';
