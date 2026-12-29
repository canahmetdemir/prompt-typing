import { langFromSearch, uiLang } from '../i18n/index.ts';
import { href, internalTarget, matchRoute, routeKey, setLangParam, type Route } from './route.ts';

const address = () => location.pathname + location.search + location.hash;

let current = $state.raw<Route>({ name: 'home', params: {} });
let onRouteChange: () => void = () => {};

export function route(): Route {
  return current;
}

function sync(): void {
  const next = matchRoute(location.pathname, location.search);
  if (routeKey(next) === routeKey(current)) return;
  onRouteChange();
  current = next;
}

export function navigate(path: string): void {
  const target = href(path, location.search);
  if (target === address()) return;
  history.pushState(null, '', target);
  window.scrollTo(0, 0);
  sync();
}

/** Adresteki `lang` değerini geçmişe yeni kayıt eklemeden günceller. */
export function replaceLang(lang: string | null): void {
  history.replaceState(history.state, '', setLangParam(address(), lang));
}

/**
 * Aynı kökene giden sıradan her <a href> tıklaması burada yakalanır ve navigate() adresteki `lang`
 * değerini korur. Ekranlar bu yüzden düz <a href="/history"> yazar; ayrı bir yardımcı gerekmez.
 */
export function startRouter(beforeChange: () => void): () => void {
  current = matchRoute(location.pathname, location.search);
  onRouteChange = beforeChange;

  const onPop = () => {
    // Eski geçmiş kaydındaki dil, kullanıcının sonraki seçimini geri almaz.
    const lang = langFromSearch(location.search);
    if (lang !== null && lang !== uiLang()) replaceLang(uiLang());
    sync();
  };
  const onClick = (event: MouseEvent) => {
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!(anchor instanceof HTMLAnchorElement)) return;
    const target = internalTarget({
      button: event.button,
      modified: event.metaKey || event.ctrlKey || event.shiftKey || event.altKey,
      prevented: event.defaultPrevented,
      url: anchor.href,
      target: anchor.target,
      download: anchor.hasAttribute('download'),
    }, location.href);
    if (target === null) return;
    event.preventDefault();
    navigate(target);
  };
  window.addEventListener('popstate', onPop);
  document.addEventListener('click', onClick);
  return () => {
    window.removeEventListener('popstate', onPop);
    document.removeEventListener('click', onClick);
  };
}
