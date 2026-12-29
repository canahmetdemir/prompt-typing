import type { Settings } from '../contracts/data.ts';

export function resolveTheme(setting: Settings['theme'], prefersDark: boolean): 'light' | 'dark' {
  return setting === 'system' ? (prefersDark ? 'dark' : 'light') : setting;
}

/** Tarayıcı çubuğunun rengi; src/ui/tokens.css içindeki --ground ile aynı (test karşılaştırır). */
export const THEME_COLORS = { light: '#e6ebe8', dark: '#0e1713' } as const;
