// İki depo uygulamasının paylaştığı saf kurallar.
import { SCHEMA_VERSION, type Attempt, type ExportFile, type Settings, type WarmupResult } from '../contracts/data.ts';
import { sanitizeSettings } from './settings.ts';

/** Yeniden eskiye; eşitlikte IndexedDB'nin ters anahtar sırası. */
const newestBy = <T extends { id: string }>(time: (r: T) => number) => (a: T, b: T): number =>
  time(b) - time(a) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

export const newestWarmup = newestBy<WarmupResult>((r) => r.finishedAt);
export const newestAttempt = newestBy<Attempt>((r) => r.updatedAt);

export function exportFile(warmups: WarmupResult[], attempts: Attempt[], settings: Settings): ExportFile {
  return {
    format: 'prompt-typing',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    // Ayarlar yeniden kurulur: nesneye karışmış bir anahtar dosyaya geçemez.
    // Sunucu adresi kullanıcının ağını anlatır; dosyaya yazılmaz.
    settings: { ...sanitizeSettings(settings), customServer: null },
    warmups: warmups.sort(newestWarmup),
    attempts: attempts.sort(newestAttempt),
  };
}
