import type { ProviderId } from '../contracts/ai.ts';

export interface ProviderInfo {
  id: ProviderId;
  name: string;
  /** Anahtarın oluşturulduğu sayfa; kendi sunucusunda yoktur. */
  keyUrl?: string;
  /** Harcama veya kullanım limitlerinin görüldüğü sayfa. */
  usageUrl?: string;
  /** İstek ve anahtar bu sitenin sunucusundan aktarılır. */
  relayed?: boolean;
  /** Model listesi herkese açık; anahtar ancak ilk istekte sınanır. */
  keyCheckedOnUse?: boolean;
  keyOptional?: boolean;
  /** Liste uzun veya "yeniden eskiye" anlamlı değil: model kendiliğinden seçilmez. */
  chooseModel?: boolean;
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
  {
    id: 'nvidia', name: 'NVIDIA', relayed: true, keyCheckedOnUse: true, chooseModel: true,
    keyUrl: 'https://build.nvidia.com/settings/api-keys',
    usageUrl: 'https://build.nvidia.com',
  },
  {
    id: 'openrouter', name: 'OpenRouter', chooseModel: true,
    keyUrl: 'https://openrouter.ai/settings/keys',
    usageUrl: 'https://openrouter.ai/settings/credits',
  },
  {
    id: 'groq', name: 'Groq', chooseModel: true,
    keyUrl: 'https://console.groq.com/keys',
    usageUrl: 'https://console.groq.com/settings/limits',
  },
  {
    id: 'mistral', name: 'Mistral', chooseModel: true,
    keyUrl: 'https://console.mistral.ai/api-keys',
    usageUrl: 'https://console.mistral.ai/usage',
  },
  // Adı arayüz dilinde connect modülü yazar.
  { id: 'custom', name: 'OpenAI-compatible server', keyOptional: true, chooseModel: true },
];
