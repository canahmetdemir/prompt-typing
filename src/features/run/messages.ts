import type { TextPath } from '../../connect/index.ts';
import { defineMessages } from '../../i18n/index.ts';
import type { Finding } from './run.ts';

type Name = { name: string };
/** free: kendi sunucusu; ücretten söz edilmez. */
type Free = { free: boolean };
type Sent = { name: string; path: TextPath; server: string };
type Writer = { name: string; model: string; own: boolean };

export const headlines = defineMessages<Record<Exclude<Finding, 'changed'>, string>>(
  {
    ready: 'Bu prompt’a ne cevap gelecek?',
    answered: 'Prompt’una gelen cevap bu',
    cut: 'Cevap yarıda kaldı',
    compare: 'İki sürümünü yan yana çalıştır',
    'one-cut': 'Cevaplardan biri yarıda kaldı',
    same: 'İki sürüm aynı cevabı aldı',
  },
  {
    ready: 'What will this prompt get back?',
    answered: 'This is what your prompt got back',
    cut: 'The answer was cut off',
    compare: 'Run your two versions side by side',
    'one-cut': 'One of the answers was cut off',
    same: 'Both versions got the same answer',
  },
);

export const messages = defineMessages(
  {
    changed: ({ added, count }: { added: number; count: string }) =>
      added === 0 ? 'İki sürüm farklı cevap aldı'
        : added === 1 ? 'Tek cümle ekledin, cevap değişti'
          : `${count} cümle yazdın veya değiştirdin, cevap da farklı`,
    lead: 'Metin olduğu gibi gider; araya başka bir talimat eklenmez.',
    first: 'İlk sürümün',
    previous: 'Önceki sürümün',
    newer: 'Yeni sürümün',
    next: 'Sonraki sürümün',
    only: 'Prompt’un',
    added: '(yeni)',
    answer: 'Cevap',
    run: 'Çalıştır',
    rerun: 'Yeniden çalıştır',
    rerunNote: ({ free }: Free): string => (free ? 'Yeni bir istek gönderir.' : 'Yeni, ücretli bir istek gönderir.'),
    both: 'İkisini sırayla çalıştır',
    bothNote: ({ free }: Free): string => (free ? 'İki ayrı istek gönderir.' : 'İki ayrı, ücretli istek gönderir.'),
    sends: ({ name, path, server }: Sent) =>
      path === 'own' ? `Çalıştırdığında metnin kendi sunucuna (${server}) gider.`
        : `Çalıştırdığında metnin seçtiğin sağlayıcıya (${name}) gider; ücreti senin hesabından alınır.${
          path === 'relay' ? ' Yolda bu uygulamayı sunan sunucudan geçer, orada saklanmaz.' : ''}`,
    running: ({ name }: Name) => `${name} yazıyor`,
    stop: 'Durdur',
    partial: 'Cevap tamamlanmadı; gelen bölüm kaydedilmedi.',
    cut: 'Cevap uzunluk sınırında kesildi.',
    wrote: ({ name, model, own }: Writer) =>
      own ? `Kendi sunucun yazdı (model: ${model}).` : `${name} yazdı (model: ${model}), senin anahtarınla.`,
    notSaved: 'Cevap bu tarayıcıya kaydedilemedi; ekrandan ayrılınca kaybolur.',
    needKey: 'Çalıştırmak için anahtar gerekir',
    needKeyBody: 'Kendi anahtarınla burada çalıştır. Anahtarın yoksa prompt’u kopyala, kullandığın sohbete yapıştır.',
    modelTitle: 'Bir model seç',
    modelBody: ({ name, free }: Name & Free) =>
      free ? 'Sunucun kayıtlı ama model seçilmedi.' : `${name} anahtarın kayıtlı ama model seçilmedi.`,
    addKey: 'Anahtar ekle',
    replaceKey: 'Anahtarı değiştir',
    openSettings: 'Ayarları aç',
    openLimits: 'Limit sayfasını aç',
    retry: 'Yeniden dene',
    copy: 'Prompt’u kopyala',
    revise: 'Prompt’unu düzelt',
    reviseLimit: 'Bu denemede sürüm sınırına ulaştın.',
    task: 'Sıradaki görev',
    missingTitle: 'Bu deneme bulunamadı',
    missingBody: 'Silinmiş olabilir ya da bağlantı bu tarayıcıya ait değil.',
    noVersionTitle: 'Henüz bitirilmiş bir metin yok',
    noVersionBody: 'Çalıştırmak için önce prompt’unu yazıp bitir.',
    continueTask: 'Yazmaya devam et',
    failedTitle: 'Deneme okunamadı',
    failedBody: 'Tarayıcıdaki kayıt açılamadı. Sayfayı yenileyip yeniden dene.',
    home: 'Başlangıca dön',
  },
  {
    changed: ({ added, count }: { added: number; count: string }) =>
      added === 0 ? 'The two versions got different answers'
        : added === 1 ? 'You added one sentence, and the answer changed'
          : `You wrote or changed ${count} sentences, and the answer differs`,
    lead: 'The text is sent as it is, with no other instructions added.',
    first: 'Your first version',
    previous: 'Your previous version',
    newer: 'Your new version',
    next: 'Your next version',
    only: 'Your prompt',
    added: '(new)',
    answer: 'Answer',
    run: 'Run',
    rerun: 'Run again',
    rerunNote: ({ free }: Free): string => (free ? 'Sends a new request.' : 'Sends a new, paid request.'),
    both: 'Run both, one after the other',
    bothNote: ({ free }: Free): string => (free ? 'Sends two separate requests.' : 'Sends two separate, paid requests.'),
    sends: ({ name, path, server }: Sent) =>
      path === 'own' ? `When you run it, your text goes to your own server (${server}).`
        : `When you run it, your text goes to ${name} and the cost is charged to your account.${
          path === 'relay' ? ' It passes through the server that serves this app and is not stored there.' : ''}`,
    running: ({ name }: Name) => `${name} is writing`,
    stop: 'Stop',
    partial: 'The answer is not complete; what arrived was not saved.',
    cut: 'The answer hit the length limit.',
    wrote: ({ name, model, own }: Writer) =>
      own ? `Your own server wrote this (model: ${model}).` : `${name} wrote this (model: ${model}), using your key.`,
    notSaved: 'The answer could not be saved in this browser; it is gone once you leave this screen.',
    needKey: 'Running needs a key',
    needKeyBody: 'Run it here with your own key. No key? Copy the prompt and paste it into the chat you use.',
    modelTitle: 'Pick a model',
    modelBody: ({ name, free }: Name & Free) =>
      free ? 'Your server is saved, but no model is chosen.' : `Your ${name} key is saved, but no model is chosen.`,
    addKey: 'Add a key',
    replaceKey: 'Replace the key',
    openSettings: 'Open settings',
    openLimits: 'Open the limits page',
    retry: 'Try again',
    copy: 'Copy the prompt',
    revise: 'Revise your prompt',
    reviseLimit: 'This attempt has reached the version limit.',
    task: 'Next task',
    missingTitle: 'This attempt was not found',
    missingBody: 'It may have been deleted, or the link belongs to another browser.',
    noVersionTitle: 'No finished text yet',
    noVersionBody: 'Write and finish your prompt first, then run it.',
    continueTask: 'Keep writing',
    failedTitle: 'The attempt could not be read',
    failedBody: 'The record in your browser could not be opened. Reload the page and try again.',
    home: 'Back to start',
  },
);
