import type { PointKind } from '../../contracts/content.ts';
import type { TextPath } from '../../connect/index.ts';
import { defineMessages } from '../../i18n/index.ts';

type Name = { name: string };
/** free: kendi sunucusu; ücretten söz edilmez. */
type Free = { free: boolean };
type Sent = { name: string; path: TextPath; server: string };
type Writer = { name: string; model: string; own: boolean };

export const messages = defineMessages(
  {
    askTitle: 'Bir de yapay zekâya sor',
    askBody: 'Kendi anahtarınla burada yorum al. Anahtarın yoksa metni kopyala, kullandığın sohbete yapıştır.',
    askConnected: ({ name, path, server }: Sent) =>
      path === 'own' ? `Yorum istediğinde metnin ve görevdeki durum kendi sunucuna (${server}) gider.`
        : `Yorum istediğinde metnin ve görevdeki durum seçtiğin sağlayıcıya (${name}) gider; ücreti senin hesabından alınır.${
          path === 'relay' ? ' Yolda bu uygulamayı sunan sunucudan geçer, orada saklanmaz.' : ''}`,
    modelTitle: 'Bir model seç',
    modelBody: ({ name, free }: Name & Free) =>
      free ? 'Sunucun kayıtlı ama model seçilmedi.' : `${name} anahtarın kayıtlı ama model seçilmedi.`,
    ask: ({ name }: Name) => `Yorum iste (${name})`,
    askAgain: 'Yeniden sor',
    askAgainNote: ({ free }: Free): string => (free ? 'Yeniden sormak yeni bir istektir.' : 'Yeniden sormak yeni, ücretli bir istektir.'),
    reading: ({ name }: Name) => `${name} okuyor`,
    waiting: 'Yanıt bekleniyor',
    stop: 'Durdur',
    addKey: 'Anahtar ekle',
    replaceKey: 'Anahtarı değiştir',
    openSettings: 'Ayarları aç',
    openLimits: 'Limit sayfasını aç',
    retry: 'Yeniden dene',
    copy: 'Metni kopyala',
    showPrevious: 'Önceki yorumu göster',
    cutTitle: 'Yanıt yarıda kaldı',
    cutBody: ({ free }: Free) =>
      `Yanıt uzunluk sınırında kesildi.${free ? '' : ' Yeniden sorarsan yeni bir istek olarak ücretlenir.'}`,
    unreadableBody: ({ free }: Free) =>
      `Gelen yazıyı olduğu gibi gösterebiliriz.${free ? '' : ' Yeniden sorarsan yeni bir istek olarak ücretlenir.'}`,
    showRaw: 'Yanıtı göster',
    hideRaw: 'Yanıtı gizle',
    raw: 'Gelen yanıt',
    understood: 'Senden anladığım',
    clearKind: ({ label }: { label: string }) => `${label} açık`,
    clearOther: 'Açık olan',
    more: 'Bir şey daha',
    notes: 'Yorumlar',
    marked: 'Yazdığın prompt',
    revise: 'Prompt’unu düzelt',
    reviseLimit: 'Bu denemede sürüm sınırına ulaştın.',
    run: 'Böyle çalıştır',
    next: 'Sıradaki görev',
    writtenBy: ({ name, model, own }: Writer) =>
      own ? `Yorumu kendi sunucun yazdı (model: ${model}).` : `Yorumu ${name} yazdı (model: ${model}), senin anahtarınla.`,
    notSaved: 'Yorum bu tarayıcıya kaydedilemedi; ekrandan ayrılınca kaybolur.',
    missingTitle: 'Bu deneme bulunamadı',
    missingBody: 'Silinmiş olabilir ya da bağlantı bu tarayıcıya ait değil.',
    noVersionTitle: 'Henüz bitirilmiş bir metin yok',
    noVersionBody: 'Yorum için önce prompt’unu yazıp bitir.',
    continueTask: 'Yazmaya devam et',
    failedTitle: 'Deneme okunamadı',
    failedBody: 'Tarayıcıdaki kayıt açılamadı. Sayfayı yenileyip yeniden dene.',
    home: 'Başlangıca dön',
  },
  {
    askTitle: 'Ask an AI too',
    askBody: 'Get feedback here with your own key. No key? Copy the text and paste it into the chat you use.',
    askConnected: ({ name, path, server }: Sent) =>
      path === 'own' ? `When you ask, your text and the task’s situation go to your own server (${server}).`
        : `When you ask, your text and the task’s situation go to ${name}, and the cost is charged to your account.${
          path === 'relay' ? ' They pass through the server that serves this app and are not stored there.' : ''}`,
    modelTitle: 'Pick a model',
    modelBody: ({ name, free }: Name & Free) =>
      free ? 'Your server is saved, but no model is chosen.' : `Your ${name} key is saved, but no model is chosen.`,
    ask: ({ name }: Name) => `Ask ${name}`,
    askAgain: 'Ask again',
    askAgainNote: ({ free }: Free): string => (free ? 'Asking again is a new request.' : 'Asking again is a new, paid request.'),
    reading: ({ name }: Name) => `${name} is reading`,
    waiting: 'Waiting for the answer',
    stop: 'Stop',
    addKey: 'Add a key',
    replaceKey: 'Replace the key',
    openSettings: 'Open settings',
    openLimits: 'Open the limits page',
    retry: 'Try again',
    copy: 'Copy the text',
    showPrevious: 'Show the earlier feedback',
    cutTitle: 'The answer was cut off',
    cutBody: ({ free }: Free) => `The answer hit the length limit.${free ? '' : ' Asking again is charged as a new request.'}`,
    unreadableBody: ({ free }: Free) =>
      `We can show what was written as it is.${free ? '' : ' Asking again is charged as a new request.'}`,
    showRaw: 'Show the answer',
    hideRaw: 'Hide the answer',
    raw: 'Answer as received',
    understood: 'What I understood',
    clearKind: ({ label }: { label: string }) => `Clear: ${label}`,
    clearOther: 'Clear',
    more: 'One more thing',
    notes: 'Feedback notes',
    marked: 'Your prompt',
    revise: 'Revise your prompt',
    reviseLimit: 'This attempt has reached the version limit.',
    run: 'Run it as it is',
    next: 'Next task',
    writtenBy: ({ name, model, own }: Writer) =>
      own ? `Your own server wrote this feedback (model: ${model}).` : `${name} wrote this feedback (model: ${model}), using your key.`,
    notSaved: 'The feedback could not be saved in this browser; it is gone once you leave this screen.',
    missingTitle: 'This attempt was not found',
    missingBody: 'It may have been deleted, or the link belongs to another browser.',
    noVersionTitle: 'No finished text yet',
    noVersionBody: 'Write and finish your prompt first, then ask for feedback.',
    continueTask: 'Keep writing',
    failedTitle: 'The attempt could not be read',
    failedBody: 'The record in your browser could not be opened. Reload the page and try again.',
    home: 'Back to start',
  },
);

/** Eksik parçanın metnin sonuna konan çağrısı. */
export const gapLabels = defineMessages<Record<PointKind, string>>(
  { goal: 'ne yapılsın?', context: 'durum ne?', result: 'ne istiyorsun?', form: 'nasıl olsun?', limits: 'sınır var mı?' },
  { goal: 'what to do?', context: 'what happened?', result: 'what do you want?', form: 'what tone or form?', limits: 'any limits?' },
);
