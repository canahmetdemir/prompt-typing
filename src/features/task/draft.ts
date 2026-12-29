import type { ComposeStats } from '../../contracts/compose.ts';
import type { Lang } from '../../contracts/base.ts';
import type { Attempt } from '../../contracts/data.ts';
import { carryMarks } from '../../domain/index.ts';

/** Yazma alanının açılacağı metin: taslak, yoksa son sürüm. */
export function openingText(attempt: Attempt): string {
  return attempt.draft ?? attempt.versions.at(-1)?.text ?? '';
}

/** `attempts` yeniden eskiye sıralıdır. */
export function findResumable(attempts: readonly Attempt[], taskId: string, lang: Lang): Attempt | null {
  return attempts.find((a) => a.taskId === taskId && a.lang === lang && a.draft?.trim()) ?? null;
}

export function countWords(text: string): number {
  return text.match(/\S+/g)?.length ?? 0;
}

/** Metni sürüme çevirir; son sürümle aynıysa sürüm eklemez. */
export function finishAttempt(attempt: Attempt, text: string, stats: ComposeStats, now: number): Attempt {
  const last = attempt.versions.at(-1);
  if (last?.text === text) return { ...attempt, draft: null, updatedAt: now };
  const marks = last ? carryMarks(last.text, last.marks, text) : [];
  const version = { savedAt: now, text, stats, marks, review: null, output: null };
  return { ...attempt, draft: null, updatedAt: now, versions: [...attempt.versions, version] };
}
