import type { Lang, Topic } from '../../contracts/base.ts';
import type { PointKind, Task, TextMark } from '../../contracts/content.ts';
import type { Attempt } from '../../contracts/data.ts';
import { suggestTask } from '../../domain/index.ts';

export const TOPICS = ['message', 'learn', 'plan', 'work', 'code'] as const satisfies readonly Topic[];

/**
 * Kart listesi. Bütün konularda: baş görevin konusu dışındaki her konudan bir görev.
 * Tek konuda: baş görev dışındaki hepsi, denenmemişler önde.
 */
export function cardTasks(
  tasks: readonly Task[],
  view: { topic: Topic | 'any'; hero: Task; lang: Lang },
  attempts: readonly Attempt[],
  rng: () => number,
): Task[] {
  if (view.topic === 'any') {
    return TOPICS.filter((topic) => topic !== view.hero.topic)
      .map((topic) => suggestTask(tasks, { topic, lang: view.lang }, attempts, rng))
      .filter((task) => task !== null);
  }
  const tried = new Set(attempts.map((a) => a.taskId));
  return tasks
    .filter((t) => t.topic === view.topic && t.id !== view.hero.id)
    .sort((a, b) => Number(tried.has(a.id)) - Number(tried.has(b.id)));
}

export function doneTaskIds(attempts: readonly Attempt[]): ReadonlySet<string> {
  return new Set(attempts.filter((a) => a.versions.length > 0).map((a) => a.taskId));
}

export function latestDraft(attempts: readonly Attempt[]): Attempt | null {
  let latest: Attempt | null = null;
  for (const a of attempts) {
    if (a.draft?.trim() && (latest === null || a.updatedAt > latest.updatedAt)) latest = a;
  }
  return latest;
}

export interface Holed { text: string; marks: TextMark[]; at: number; kind: PointKind }

/** Örnekten tek bir parçanın cümlesini çıkarır; kalan işaretler yeni konumlara kayar. */
export function withoutPart(text: string, marks: readonly TextMark[]): Holed | null {
  for (const kind of ['result', 'context', 'limits', 'form'] as const) {
    const [range, ...more] = marks.filter((m) => m.kind === kind);
    if (!range || more.length > 0) continue;
    const { start, end } = range;
    // Cümle başka bir parça da taşıyorsa çıkarılınca o da eksilir.
    if (marks.some((m) => m.kind !== kind && m.start < end && m.end > start)) continue;
    const shift = (at: number) => (at >= end ? at - (end - start) : at);
    return {
      text: text.slice(0, start) + text.slice(end),
      marks: marks.filter((m) => m.kind !== kind).map((m) => ({ ...m, start: shift(m.start), end: shift(m.end) })),
      at: start,
      kind,
    };
  }
  return null;
}
