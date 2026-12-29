import { defineMessages } from '../i18n/index.ts';

type Provider = { name: string; to: string; at: string };

export const messages = defineMessages(
  {
    title: 'Kendi yapay zekânı bağla',
    provider: 'Sağlayıcı',
    key: 'API anahtarı',
    keyMissing: 'Önce anahtarını yapıştır.',
    createKey: ({ at }: Provider) => `${at} anahtar aç`,
    lifetime: 'Anahtar ne kadar saklansın?',
    tab: 'Sekme kapanınca sil',
    device: 'Bu cihazda sakla',
    note: ({ to }: Provider) =>
      `Yazdığın metin, sen sorduğunda ${to} gider ve ücreti senin hesabından alınır. Harcama limiti olan ayrı bir anahtar kullan. ChatGPT Plus ve Claude Pro aboneliği API anahtarı içermez.`,
    connect: 'Bağlan',
    connecting: 'Anahtar sınanıyor',
    cancel: 'Vazgeç',
    chooseModel: ({ name }: Provider) => `${name} anahtarı kabul etti. Şimdi bir model seç.`,
    model: 'Model',
    save: 'Bu modeli kullan',
  },
  {
    title: 'Connect your own AI',
    provider: 'Provider',
    key: 'API key',
    keyMissing: 'Paste your key first.',
    createKey: ({ name }: Provider) => `Create a key at ${name}`,
    lifetime: 'How long should the key be kept?',
    tab: 'Delete when the tab closes',
    device: 'Keep on this device',
    note: ({ name }: Provider) =>
      `Your text goes to ${name} when you ask, and the cost is charged to your account. Use a separate key with a spending limit. ChatGPT Plus and Claude Pro subscriptions do not include an API key.`,
    connect: 'Connect',
    connecting: 'Checking the key',
    cancel: 'Cancel',
    chooseModel: ({ name }: Provider) => `${name} accepted the key. Now pick a model.`,
    model: 'Model',
    save: 'Use this model',
  },
);
