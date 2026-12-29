import type { Lang, Topic } from '../contracts/base.ts';
import type { Task } from '../contracts/content.ts';
import type { Attempt, WarmupResult } from '../contracts/data.ts';
import { randomItem } from './random.ts';

/** Hiç yapılmamışlardan biri; hepsi yapıldıysa en eskisi. */
function freshest(tasks: readonly Task[], lastAt: ReadonlyMap<string, number>, rng: () => number): Task | null {
  if (tasks.length === 0) return null;
  const at = (task: Task) => lastAt.get(task.id) ?? -Infinity;
  const oldest = Math.min(...tasks.map(at));
  return randomItem(tasks.filter((task) => at(task) === oldest), rng);
}

function latest(entries: Iterable<readonly [string, number]>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [id, at] of entries) out.set(id, Math.max(at, out.get(id) ?? at));
  return out;
}

export function suggestTask(
  tasks: readonly Task[],
  filter: { topic: Topic | 'any'; lang: Lang },
  attempts: readonly Attempt[],
  rng: () => number,
): Task | null {
  const tried = latest(
    attempts.filter((a) => a.lang === filter.lang).map((a) => [a.taskId, a.updatedAt] as const),
  );
  return freshest(tasks.filter((t) => filter.topic === 'any' || t.topic === filter.topic), tried, rng);
}

/** Aynı konunun başka görevi: görevin kendi örneği önceden görülmesin. */
export function warmupFor(
  task: Task,
  tasks: readonly Task[],
  warmups: readonly WarmupResult[],
  rng: () => number,
): Task | null {
  const typed = latest(warmups.map((w) => [w.taskId, w.finishedAt] as const));
  return freshest(tasks.filter((t) => t.topic === task.topic && t.id !== task.id), typed, rng);
}
