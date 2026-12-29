import type { ProviderId } from '../contracts/ai.ts';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  /** Anahtarın oluşturulduğu sayfa. */
  keyUrl: string;
  /** Harcama veya kullanım limitlerinin görüldüğü sayfa. */
  usageUrl: string;
}

export const PROVIDERS: readonly ProviderInfo[] = [
  {
    id: 'anthropic', name: 'Claude (Anthropic)',
    keyUrl: 'https://platform.claude.com/settings/keys',
    usageUrl: 'https://platform.claude.com/spending/spend-limits',
  },
  {
    id: 'openai', name: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    usageUrl: 'https://platform.openai.com/settings/organization/limits',
  },
  {
    id: 'google', name: 'Gemini (Google)',
    keyUrl: 'https://aistudio.google.com/apikey',
    usageUrl: 'https://aistudio.google.com/usage',
  },
];
