export type RouteName =
  | 'home' | 'warmup' | 'task' | 'attempt' | 'history' | 'settings' | 'about' | 'not-found';
export interface Route { name: RouteName; params: Record<string, string> }

const STATIC: Record<string, RouteName> = {
  '/': 'home', '/history': 'history', '/settings': 'settings', '/about': 'about',
};

const WITH_ID = [
  { pattern: /^\/warmup\/([^/]+)$/, name: 'warmup', param: 'taskId' },
  { pattern: /^\/task\/([^/]+)$/, name: 'task', param: 'taskId' },
  { pattern: /^\/attempt\/([^/]+)$/, name: 'attempt', param: 'id' },
] as const;

function decode(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** params: sorgu parametreleri (lang hariç) ve yol parametreleri. */
export function matchRoute(pathname: string, search: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') || '/' : pathname;
  const params: Record<string, string> = Object.fromEntries(new URLSearchParams(search));
  delete params.lang;
  if (Object.hasOwn(STATIC, path)) return { name: STATIC[path]!, params };
  for (const { pattern, name, param } of WITH_ID) {
    const match = pattern.exec(path);
    const value = match ? decode(match[1]!) : null;
    if (value !== null) return { name, params: { ...params, [param]: value } };
  }
  return { name: 'not-found', params: {} };
}

/** Aynı anahtar aynı ekran örneği demektir; yalnızca dil değişince ekran yeniden kurulmaz. */
export function routeKey(route: Route): string {
  return JSON.stringify([route.name, Object.entries(route.params).sort()]);
}

/** Uygulama içi adres; geçerli adreste `lang` varsa korur. */
export function href(path: string, currentSearch: string): string {
  const url = new URL(path, 'http://app.invalid');
  const lang = new URLSearchParams(currentSearch).get('lang');
  if (lang !== null && !url.searchParams.has('lang')) url.searchParams.set('lang', lang);
  return url.pathname + url.search + url.hash;
}

/** `lang` parametresini değiştirir; null ise kaldırır. */
export function setLangParam(path: string, lang: string | null): string {
  const url = new URL(path, 'http://app.invalid');
  if (lang === null) url.searchParams.delete('lang');
  else url.searchParams.set('lang', lang);
  return url.pathname + url.search + url.hash;
}

export interface LinkClick {
  button: number; modified: boolean; prevented: boolean;
  url: string; target: string; download: boolean;
}

/** Uygulamanın kendisi yönlendirecekse gidilecek yol, tarayıcıya bırakılacaksa null. */
export function internalTarget(click: LinkClick, current: string): string | null {
  if (click.prevented || click.modified || click.button !== 0 || click.download) return null;
  if (click.target !== '' && click.target !== '_self') return null;
  const url = new URL(click.url);
  const here = new URL(current);
  if (url.origin !== here.origin) return null;
  // Aynı sayfadaki çapa bağlantısı tarayıcınındır.
  if (url.hash !== '' && url.pathname === here.pathname && url.search === here.search) return null;
  return url.pathname + url.search + url.hash;
}
