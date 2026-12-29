import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyLang, defineMessages, formatDate, formatNumber, onLangChange, pick, resolveLang, setLang, uiLang } from './index.ts';

describe('language priority', () => {
  it.each([
    ['?lang=tr', 'en', 'en-US', 'tr'],
    ['?lang=en', 'tr', 'tr-TR', 'en'],
    ['?lang=de', 'tr', 'en-US', 'tr'],
    ['?lang=', null, 'tr', 'tr'],
    ['', 'en', 'tr-TR', 'en'],
    ['', null, 'TR-tr', 'tr'],
    ['', 'fr', 'de-DE', 'en'],
    ['', null, undefined, 'en'],
  ])('search=%s saved=%s browser=%s -> %s', (search, saved, browser, expected) => {
    expect(resolveLang(search, saved, browser)).toBe(expected);
  });
});

describe('language state', () => {
  afterEach(() => applyLang('en'));
  const messages = defineMessages({ hello: 'Merhaba' }, { hello: 'Hello' });

  it('switches dictionary, numbers and dates together', () => {
    applyLang('tr');
    expect(pick(messages).hello).toBe('Merhaba');
    expect(formatNumber(1234.5)).toBe('1.234,5');
    expect(formatDate(new Date(2026, 0, 5), { month: 'long' })).toBe('Ocak');
    applyLang('en');
    expect(pick(messages).hello).toBe('Hello');
    expect(formatNumber(1234.5)).toBe('1,234.5');
  });

  it('notifies the listener on a user choice only', () => {
    const listener = vi.fn();
    onLangChange(listener);
    applyLang('tr');
    expect(listener).not.toHaveBeenCalled();
    setLang('en');
    expect(listener).toHaveBeenCalledExactlyOnceWith('en');
    expect(uiLang()).toBe('en');
  });
});
