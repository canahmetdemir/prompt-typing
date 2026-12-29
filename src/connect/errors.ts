import type { AiErrorCode, ProviderId } from '../contracts/ai.ts';
import { pick } from '../i18n/index.ts';
import { providerName } from './providers.ts';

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
      title: 'Model kullanılamıyor',
      body: `${name} seçtiğin modeli şu an vermiyor. Ayarlar’dan başka bir model seç.`,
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
      body: `${name} isteği tamamlanamadı. Yeniden dene; yine olmazsa Ayarlar’dan başka bir model seç.`,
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
      title: 'This model is not available',
      body: `${name} is not serving the model you chose right now. Pick another one in Settings.`,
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
      body: `The ${name} request could not be completed. Try again, and if it keeps failing pick another model in Settings.`,
    }),
  },
};

/** Kendi sunucusunda sağlayıcı hesabı, ücret ve sağlayıcı sayfası yoktur. */
const ownServer: Record<'tr' | 'en', Partial<Record<AiErrorCode, { title: string; body: string }>>> = {
  tr: {
    'invalid-key': { title: 'Sunucun bu anahtarı kabul etmedi', body: 'Sunucuda tanımlı anahtarı yazdığını kontrol et.' },
    'no-access': { title: 'Sunucun isteği reddetti', body: 'Anahtarı ve sunucunun erişim ayarlarını kontrol et.' },
    network: {
      title: 'Sunucuna ulaşılamadı',
      body: 'Sunucunun çalıştığını ve adresin doğru olduğunu kontrol et. Sunucunun bu sayfadan gelen isteklere izin vermesi (CORS) gerekir; tarayıcın yerel ağ erişimi için izin sorarsa onayla. Siteyi barındıran başka adres eklemediyse yalnızca bu bilgisayardaki sunuculara bağlanılabilir.',
    },
    overloaded: { title: 'Sunucun şu an yanıt veremiyor', body: 'Sunucunun günlüğüne bak ve biraz sonra yeniden dene.' },
    'model-not-found': { title: 'Model kullanılamıyor', body: 'Sunucun seçtiğin modeli vermiyor. Ayarlar’dan başka bir model seç.' },
    'bad-response': { title: 'Yanıt beklenen biçimde gelmedi', body: 'Yeniden sorabilirsin; olmazsa başka bir model dene.' },
    unknown: {
      title: 'Bir şeyler ters gitti',
      body: 'Sunucun isteği tamamlayamadı. Metin modelin sığdırabildiğinden uzun olabilir; başka bir model de deneyebilirsin.',
    },
  },
  en: {
    'invalid-key': { title: 'Your server did not accept this key', body: 'Check that you typed the key set on the server.' },
    'no-access': { title: 'Your server refused the request', body: 'Check the key and the access settings of your server.' },
    network: {
      title: 'Your server could not be reached',
      body: 'Check that the server is running and the address is right. It has to allow requests from this page (CORS), and if your browser asks for local network access, allow it. Unless the host of this site added other addresses, only servers on this computer can be reached.',
    },
    overloaded: { title: 'Your server cannot answer right now', body: 'Look at the server’s log and try again in a moment.' },
    'model-not-found': { title: 'This model is not available', body: 'Your server is not serving the model you chose. Pick another one in Settings.' },
    'bad-response': { title: 'The answer came in an unexpected form', body: 'You can ask again, or try another model.' },
    unknown: {
      title: 'Something went wrong',
      body: 'Your server could not finish the request. The text may be longer than the model can take; you can also try another model.',
    },
  },
};

/** Model listesi alınırken 404 veya JSON olmayan yanıt, kendi sunucusunda yanlış adres demektir. */
export const listErrorCode = (provider: ProviderId, code: AiErrorCode): AiErrorCode =>
  provider === 'custom' && (code === 'model-not-found' || code === 'bad-response') ? 'network' : code;

export function aiErrorMessage(
  code: AiErrorCode, provider: ProviderId | null = null, retryAfterMs: number | null = null,
): { title: string; body: string } {
  const own = provider === 'custom' ? pick(ownServer)[code] : undefined;
  if (own) return own;
  const seconds = retryAfterMs === null ? null : Math.max(1, Math.ceil(retryAfterMs / 1000));
  return pick(texts)[code]({ name: provider ? providerName(provider) : '', seconds });
}
