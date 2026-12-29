import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { resolveLang } from '../i18n/index.ts';
import { updateNoticeVisible } from './notice.ts';
import { href, internalTarget, matchRoute, routeKey, setLangParam, stepOf, type LinkClick } from './route.ts';
import { resolveTheme, THEME_COLORS } from './theme.ts';

describe('routing', () => {
  it.each([
    ['/', 'home', {}], ['/history/', 'history', {}], ['/settings', 'settings', {}], ['/about', 'about', {}],
    ['/warmup/late-parcel', 'warmup', { taskId: 'late-parcel' }],
    ['/task/late-parcel', 'task', { taskId: 'late-parcel' }],
    ['/attempt/abc', 'attempt', { id: 'abc' }],
    ['/attempt/abc/mark', 'mark', { id: 'abc' }],
    ['/attempt/abc/review/', 'review', { id: 'abc' }],
    ['/attempt/abc/run', 'run', { id: 'abc' }],
  ])('matches %s', (path, name, params) => {
    expect(matchRoute(path, '')).toEqual({ name, params });
  });

  it.each(['/nope', '/task', '/task/', '/attempt/a/b', '/history/x', '/warmup/%E0%A4%A', '/constructor'])(
    'treats %s as unknown', (path) => {
      expect(matchRoute(path, '').name).toBe('not-found');
    });

  it('passes path and query parameters, without lang; the path wins', () => {
    expect(matchRoute('/attempt/a%20b', '?v=2&id=x&lang=tr')).toEqual({ name: 'attempt', params: { id: 'a b', v: '2' } });
    expect(matchRoute('/warmup/a', '?next=b').params).toEqual({ taskId: 'a', next: 'b' });
  });

  it('keeps the screen when only the language changes', () => {
    expect(routeKey(matchRoute('/history', '?lang=tr'))).toBe(routeKey(matchRoute('/history', '?lang=en')));
    expect(routeKey(matchRoute('/attempt/1', ''))).not.toBe(routeKey(matchRoute('/attempt/2', '')));
  });

  it('href keeps lang only when the current address has it', () => {
    expect(href('/history', '?lang=tr')).toBe('/history?lang=tr');
    expect(href('/task/a?attempt=1', '?lang=en&x=1')).toBe('/task/a?attempt=1&lang=en');
    expect(href('/history?lang=en', '?lang=tr')).toBe('/history?lang=en');
    expect(href('/history', '')).toBe('/history');
    expect(setLangParam('/task/a?attempt=1&lang=tr#x', null)).toBe('/task/a?attempt=1#x');
  });

  it('intercepts only plain same-origin link clicks', () => {
    const click: LinkClick = {
      button: 0, modified: false, prevented: false, target: '', download: false, url: 'http://a.test/history',
    };
    const here = 'http://a.test/';
    expect(internalTarget(click, here)).toBe('/history');
    for (const other of [
      { button: 1 }, { modified: true }, { prevented: true }, { download: true }, { target: '_blank' },
      { url: 'http://b.test/history' }, { url: 'blob:http://b.test/1' }, { url: 'mailto:x@y.test' },
      { url: 'http://a.test/#content' },
    ]) {
      expect(internalTarget({ ...click, ...other }, here), JSON.stringify(other)).toBeNull();
    }
  });
});

describe('step bar', () => {
  it.each([
    ['/task/a', 0], ['/attempt/1/mark', 1], ['/attempt/1', 2], ['/attempt/1/review', 2], ['/attempt/1/run', 2],
  ])('%s is step %i', (path, current) => {
    expect(stepOf(matchRoute(path, ''))?.current).toBe(current);
  });

  it('is absent outside a round', () => {
    for (const path of ['/', '/warmup/a', '/history', '/settings', '/about', '/nope']) {
      expect(stepOf(matchRoute(path, '')), path).toBeNull();
    }
  });

  it('links back to marking, keeping the version', () => {
    expect(stepOf(matchRoute('/attempt/1/run', '?v=2'))?.hrefs).toEqual([undefined, '/attempt/1/mark?v=2']);
    expect(stepOf(matchRoute('/attempt/1/mark', ''))?.hrefs).toEqual([undefined, undefined]);
  });
});

describe('theme colours', () => {
  const read = (path: string) => readFileSync(resolve(import.meta.dirname, path), 'utf8');

  it('match the ground token, the meta tags and the manifest', () => {
    const tokens = read('../ui/tokens.css');
    for (const color of Object.values(THEME_COLORS)) {
      expect(tokens).toContain(`--ground: ${color};`);
      expect(read('../../index.html')).toContain(`content="${color}"`);
    }
    expect(read('../../public/manifest.webmanifest')).toContain(THEME_COLORS.light);
  });
});

describe('update notice', () => {
  it('is never visible while the user is busy', () => {
    for (const waiting of [false, true]) {
      for (const chunkFailed of [false, true]) {
        expect(updateNoticeVisible({ waiting, chunkFailed, busy: true })).toBe(false);
        expect(updateNoticeVisible({ waiting, chunkFailed, busy: false })).toBe(waiting || chunkFailed);
      }
    }
  });
});

describe('theme-init.js agrees with the app', () => {
  const script = readFileSync(resolve(import.meta.dirname, '../../public/theme-init.js'), 'utf8');

  function run(stored: string | null | 'blocked', prefersDark: boolean, search: string, browser: string) {
    const attributes: Record<string, string> = {};
    const root = { lang: '', style: { colorScheme: '' }, setAttribute: (k: string, v: string) => (attributes[k] = v) };
    runInNewContext(script, {
      URLSearchParams,
      localStorage: {
        getItem: () => {
          if (stored === 'blocked') throw new Error('SecurityError');
          return stored;
        },
      },
      window: { matchMedia: () => ({ matches: prefersDark }) },
      location: { search },
      navigator: { languages: [browser] },
      document: { documentElement: root },
    });
    return { theme: attributes['data-theme'], scheme: root.style.colorScheme, lang: root.lang };
  }

  const stored: (string | null)[] = [
    null, 'blocked', '{broken', 'null',
    JSON.stringify({ v: 1, theme: 'dark', uiLang: 'tr' }),
    JSON.stringify({ v: 1, theme: 'light', uiLang: 'en' }),
    JSON.stringify({ v: 1, theme: 'system', uiLang: null }),
    JSON.stringify({ v: 1, theme: 'purple', uiLang: 'fr' }),
  ];

  it.each(stored)('stored=%s', (value) => {
    let saved: { theme?: string; uiLang?: string } = {};
    try {
      saved = JSON.parse(value ?? 'null') ?? {};
    } catch {
      // bozuk kayıt
    }
    const setting = saved.theme === 'light' || saved.theme === 'dark' ? saved.theme : 'system';
    for (const prefersDark of [false, true]) {
      for (const search of ['', '?lang=tr', '?lang=en', '?lang=xx']) {
        for (const browser of ['tr-TR', 'de']) {
          const theme = resolveTheme(setting, prefersDark);
          expect(run(value, prefersDark, search, browser))
            .toEqual({ theme, scheme: theme, lang: resolveLang(search, saved.uiLang, browser) });
        }
      }
    }
  });
});
