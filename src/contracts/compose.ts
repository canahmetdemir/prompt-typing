/** Serbest yazma alanındaki tek değişiklik; `at` değişiklikten önceki metindeki konumdur. Metnin kendisi taşınmaz. */
export type ComposeEvent =
  | { op: 'edit'; t: number; at: number; removed: number; inserted: number; pasted: boolean }
  | { op: 'leave'; t: number }        // odak kaybı veya sekme gizlenmesi
  | { op: 'return'; t: number };

export interface ComposePause { at: number; ms: number }      // at: son metindeki konum

export interface ComposeStats {
  firstKeyMs: number | null;          // alan açıldıktan ilk değişikliğe
  activeMs: number;                   // ilk değişiklikten sona; ayrı kalınan süre ve uzun duraklar hariç
  typedChars: number;
  pastedChars: number;
  deletedChars: number;
  /** COMPOSE_PAUSE_MS üstü duraklar, uzundan kısaya; en çok COMPOSE_MAX_PAUSES. */
  pauses: readonly ComposePause[];
}

export interface ComposeTracker {
  apply(event: ComposeEvent): void;
  stats(now: number): ComposeStats;
}
