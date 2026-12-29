import type { ProviderId, Review } from './ai.ts';
import type { InputKind, Lang, Topic } from './base.ts';
import type { ComposeStats } from './compose.ts';
import type { TextMark } from './content.ts';
import type { Analysis, SessionIssue } from './engine.ts';

/** IndexedDB sürümü ve dışa aktarma şeması; tek sayı. */
export const SCHEMA_VERSION = 1;

export type IneligibleReason = SessionIssue | 'repeat-text';

export interface WarmupResult {
  id: string;                    // UUID v4
  finishedAt: number;            // epoch ms
  taskId: string; taskRev: number; textHash: string;
  lang: Lang; inputKind: InputKind;
  analysis: Analysis;
  ineligible: readonly IneligibleReason[];
}

export interface AiSource { provider: ProviderId; model: string; at: number }
export interface AttemptVersion {
  savedAt: number;
  text: string;
  stats: ComposeStats;
  /** Kullanıcının cümlelerine verdiği parçalar. Boşsa henüz işaretlenmemiştir; eksik sayımına girmez. */
  marks: readonly TextMark[];
  review: (Review & { source: AiSource }) | null;
  output: { text: string; truncated: boolean; source: AiSource } | null;
}
export interface Attempt {
  id: string;
  startedAt: number; updatedAt: number;
  taskId: string; taskRev: number; lang: Lang;
  /** Bitmemiş metin; sürüm kaydedilince null. */
  draft: string | null;
  versions: readonly AttemptVersion[];   // eskiden yeniye
}

export interface Settings {
  uiLang: Lang | null;           // null: tarayıcıya göre
  textLang: Lang | null;         // null: arayüz diliyle aynı
  theme: 'system' | 'light' | 'dark';
  topic: Topic | 'any';
  skipWarmup: boolean;
  /** Anahtar burada durmaz (KeyVault). */
  ai: { provider: ProviderId; model: string } | null;
  /** Kendi sunucusunun kök adresi, ör. http://localhost:8000/v1. Dışa aktarmaya girmez. */
  customServer: string | null;
}

export interface ExportFile {
  format: 'prompt-typing';
  schemaVersion: number;
  exportedAt: string;            // ISO 8601
  settings: Settings;
  warmups: WarmupResult[];
  attempts: Attempt[];
}
