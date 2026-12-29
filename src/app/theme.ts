import type { Settings } from '../contracts/data.ts';

export function resolveTheme(setting: Settings['theme'], prefersDark: boolean): 'light' | 'dark' {
  return setting === 'system' ? (prefersDark ? 'dark' : 'light') : setting;
}
