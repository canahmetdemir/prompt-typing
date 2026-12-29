import { PROVIDERS, type ProviderInfo } from '../ai/index.ts';
import type { ProviderId } from '../contracts/ai.ts';
import { defineMessages, pick } from '../i18n/index.ts';

/** Cümle içinde geçen kısa adlar ve Türkçe ek almış biçimleri. */
interface ShortName { name: string; to: string; at: string }

const SHORT_NAMES: Record<Exclude<ProviderId, 'custom'>, ShortName> = {
  anthropic: { name: 'Claude', to: 'Claude’a', at: 'Claude’da' },
  openai: { name: 'OpenAI', to: 'OpenAI’a', at: 'OpenAI’da' },
  google: { name: 'Gemini', to: 'Gemini’ye', at: 'Gemini’de' },
  nvidia: { name: 'NVIDIA', to: 'NVIDIA’ya', at: 'NVIDIA’da' },
  openrouter: { name: 'OpenRouter', to: 'OpenRouter’a', at: 'OpenRouter’da' },
  groq: { name: 'Groq', to: 'Groq’a', at: 'Groq’ta' },
  mistral: { name: 'Mistral', to: 'Mistral’e', at: 'Mistral’de' },
};

const ownServer = defineMessages(
  { name: 'Kendi sunucun', to: 'sunucuna', at: 'sunucunda' },
  { name: 'Your server', to: 'your server', at: 'your server' },
);

export const shortName = (provider: ProviderId): ShortName =>
  provider === 'custom' ? pick(ownServer) : SHORT_NAMES[provider];

export const providerName = (provider: ProviderId): string => shortName(provider).name;

export const providerInfo = (provider: ProviderId): ProviderInfo => PROVIDERS.find((p) => p.id === provider)!;

/** Metnin izlediği yol: doğrudan sağlayıcıya, bu sitenin sunucusundan veya kullanıcının sunucusuna. */
export type TextPath = 'direct' | 'relay' | 'own';
export const textPath = (provider: ProviderId): TextPath =>
  provider === 'custom' ? 'own' : providerInfo(provider).relayed ? 'relay' : 'direct';
