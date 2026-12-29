import type { AiErrorCode } from '../contracts/ai.ts';
import { pick } from '../i18n/index.ts';

type Text = (p: { name: string; seconds: number | null }) => { title: string; body: string };

const texts: Record<'tr' | 'en', Record<AiErrorCode, Text>> = {
  tr: {
    'invalid-key': ({ name }) => ({
      title: `${name} bu anahtarı kabul etmedi`,
      body: 'Baştan sona kopyalandığını kontrol et veya yeni bir anahtar aç.',
    }),
    'no-access': ({ name }) => ({
      title: 'Bu anahtarın izni yok',
      body: `${name} isteği reddetti. Anahtarın izinlerini ve hesabının ayarlarını sağlayıcının sayfasından kontrol et.`,
    }),
    quota: ({ name }) => ({
      title: 'Hesabında kullanım kalmadı',
      body: `${name} hesabındaki bakiye veya harcama limiti dolmuş. Limitini sağlayıcının sayfasından görebilirsin.`,
    }),
    'rate-limit': ({ name, seconds }) => ({
      title: 'Çok sık sordun',
      body: `${name} şimdilik yeni istek almıyor. ${seconds === null ? 'Biraz sonra' : `${seconds} saniye sonra`} yeniden dene.`,
    }),
    overloaded: ({ name }) => ({
      title: `${name} şu an yoğun`,
      body: 'Sorun sende değil. Biraz sonra yeniden dene.',
    }),
    'model-not-found': ({ name }) => ({
      title: 'Model artık yok',
      body: `Seçtiğin model ${name} listesinde görünmüyor. Ayarlar’dan başka bir model seç.`,
    }),
    refused: ({ name }) => ({
      title: `${name} yanıt vermedi`,
      body: 'Model bu metne yanıt vermeyi reddetti. Metni değiştirip yeniden sorabilirsin.',
    }),
    offline: () => ({
      title: 'Çevrimdışısın',
      body: 'Yazmaya ve karşılaştırmaya devam edebilirsin. Yapay zekâ için bağlantı gerekir.',
    }),
    network: ({ name }) => ({
      title: 'Bağlantı kurulamadı',
      body: `${name} yanıtı gelmedi veya yarıda kesildi. İnternet bağlantını kontrol edip yeniden dene.`,
    }),
    cancelled: () => ({ title: 'Durduruldu', body: 'İstek sen durdurduğun için tamamlanmadı.' }),
    'bad-response': () => ({
      title: 'Yanıt beklenen biçimde gelmedi',
      body: 'Yeniden sorabilirsin; bu yeni bir istek olarak ücretlenir.',
    }),
    unknown: ({ name }) => ({
      title: 'Bir şeyler ters gitti',
      body: `${name} isteği tamamlanamadı. Yeniden dene.`,
    }),
  },
  en: {
    'invalid-key': ({ name }) => ({
      title: `${name} did not accept this key`,
      body: 'Check that you copied all of it, or create a new key.',
    }),
    'no-access': ({ name }) => ({
      title: 'This key is not allowed to do that',
      body: `${name} refused the request. Check the key’s permissions and your account settings on the provider’s page.`,
    }),
    quota: ({ name }) => ({
      title: 'Your account has no usage left',
      body: `The balance or spending limit on your ${name} account is used up. You can see it on the provider’s page.`,
    }),
    'rate-limit': ({ name, seconds }) => ({
      title: 'Too many requests',
      body: `${name} is not taking new requests for now. Try again ${seconds === null ? 'in a moment' : `in ${seconds} seconds`}.`,
    }),
    overloaded: ({ name }) => ({
      title: `${name} is busy right now`,
      body: 'It is not your fault. Try again in a moment.',
    }),
    'model-not-found': ({ name }) => ({
      title: 'This model is gone',
      body: `The model you chose is not in the ${name} list. Pick another one in Settings.`,
    }),
    refused: ({ name }) => ({
      title: `${name} did not answer`,
      body: 'The model refused to answer this text. You can change the text and ask again.',
    }),
    offline: () => ({
      title: 'You are offline',
      body: 'You can keep writing and comparing. The AI needs a connection.',
    }),
    network: ({ name }) => ({
      title: 'Could not connect',
      body: `No answer came from ${name}, or it was cut off. Check your connection and try again.`,
    }),
    cancelled: () => ({ title: 'Stopped', body: 'The request did not finish because you stopped it.' }),
    'bad-response': () => ({
      title: 'The answer came in an unexpected form',
      body: 'You can ask again; it is charged as a new request.',
    }),
    unknown: ({ name }) => ({
      title: 'Something went wrong',
      body: `The ${name} request could not be completed. Try again.`,
    }),
  },
};

export function aiErrorMessage(
  code: AiErrorCode, providerName: string, retryAfterMs: number | null = null,
): { title: string; body: string } {
  const seconds = retryAfterMs === null ? null : Math.max(1, Math.ceil(retryAfterMs / 1000));
  return pick(texts)[code]({ name: providerName, seconds });
}
