import type { ProviderId } from '../contracts/ai.ts';

/** Cümle içinde geçen kısa adlar ve Türkçe ek almış biçimleri. */
export const SHORT_NAMES: Record<ProviderId, { name: string; to: string; at: string }> = {
  anthropic: { name: 'Claude', to: 'Claude’a', at: 'Claude’da' },
  openai: { name: 'OpenAI', to: 'OpenAI’a', at: 'OpenAI’da' },
  google: { name: 'Gemini', to: 'Gemini’ye', at: 'Gemini’de' },
};

export const providerName = (provider: ProviderId): string => SHORT_NAMES[provider].name;
