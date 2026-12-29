/** Bütün eşikler burada durur; başka dosyada sayı olarak yazılmaz. */

// Isınma: hizalama
export const RESYNC_RADIUS = 8;
export const MAX_WRONG_RUN = 8;

// Isınma: çözümleme
export const CHARS_PER_WORD = 5;
export const IKI_MAX_MS = 5000;
export const RHYTHM_MIN_SAMPLES = 20;
export const COARSE_CLOCK_MIN_INTERVALS = 30;
export const COARSE_CLOCK_SHARE = 0.95;
export const COARSE_CLOCK_STEPS_MS: readonly number[] = [16.667, 100];
export const COARSE_CLOCK_TOLERANCE_MS = 1;
export const SLOW_WORD_COUNT = 3;
/** Bekleme, medyan bekleme çarpı bu değerin altındaysa kelime "takılınan" sayılmaz. */
export const SLOW_WORD_FACTOR = 2;

// Isınma: rekor uygunluğu
export const RECORD_MIN_CHARS = 100;
export const RECORD_MIN_DURATION_MS = 15_000;
export const IDLE_LIMIT_MS = 30_000;
export const REPEAT_WINDOW_DAYS = 14;
export const DELTA_WINDOW = 10;
export const DELTA_MIN_RESULTS = 5;

// Isınma: girdi
export const PHYSICAL_CODE_SHARE = 0.9;

// Görev: yazma akışı
export const COMPOSE_PAUSE_MS = 2000;
export const COMPOSE_MAX_PAUSES = 5;
export const MAX_PROMPT_CHARS = 8000;
export const MAX_VERSIONS = 10;

// Geçmiş
/** Parça özetine giren son işaretli deneme sayısı. */
export const HISTORY_WINDOW = 9;
/** Bundan az işaretli denemede "en çok unuttuğun" denmez. */
export const HISTORY_MIN_ATTEMPTS = 3;

// Yapay zekâ
export const REVIEW_MAX_TOKENS = 1500;
export const REVIEW_MAX_TEXT_CHARS = 600;
export const REVIEW_MAX_ITEM_CHARS = 300;
export const REVIEW_MAX_ITEMS = 6;
export const REVIEW_MAX_HEADLINE_CHARS = 80;
export const RUN_MAX_TOKENS = 2000;
// Düşünme/akıl yürütme token'ları çıktı sınırından yenir. Görünen yanıtın bütçesine bu pay
// eklenir; pay yalnızca tavandır, ücret kullanılan token kadardır.
export const REASONING_HEADROOM_TOKENS = 14_000;
// Uyumlu chat/completions sağlayıcıları (NVIDIA, OpenRouter, Groq, Mistral) büyük çıktı sınırını
// reddediyor veya kullanım sınırından peşin düşüyor; akıl yürütme payı bu yüzden küçüktür.
export const COMPAT_REASONING_HEADROOM_TOKENS = 6000;
export const AI_FIRST_BYTE_TIMEOUT_MS = 60_000;

// Depo
export const MAX_IMPORT_BYTES = 20 * 1024 * 1024;

// İçerik
export const EXAMPLE_CHARS = { min: 200, max: 500 } as const;
export const SITUATION_MAX_CHARS = 320;
export const TITLE_MAX_CHARS = 40;
export const SUMMARY_MAX_CHARS = 60;
export const HINT_MAX_CHARS = 50;
export const POINT_COUNT = { min: 3, max: 5 } as const;
export const RELEASE_MIN_TASKS = 30;
export const RELEASE_MIN_TASKS_PER_TOPIC = 5;

// Kalite
export const INITIAL_JS_GZIP_MAX_BYTES = 60 * 1024;
