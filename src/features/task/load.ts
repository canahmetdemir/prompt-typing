import type { AppServices } from '../../contracts/app.ts';
import type { Lang } from '../../contracts/base.ts';
import type { Task } from '../../contracts/content.ts';
import type { Attempt } from '../../contracts/data.ts';
import { findResumable } from './draft.ts';
import { unsaved } from './keeper.ts';

export type Loaded =
  | { kind: 'write'; task: Task; attempt: Attempt | null; lang: Lang; readFailed: boolean }
  | { kind: 'gone-task'; attemptId: string | null }
  | { kind: 'gone-attempt'; taskId: string }
  | { kind: 'error' };

export async function loadTask(
  services: AppServices, taskId: string, attemptId: string | undefined, lang: Lang,
): Promise<Loaded> {
  const { store } = services.storage;
  try {
    const { tasks } = await services.catalog();
    const task = tasks.find((t) => t.id === taskId);
    let attempt: Attempt | null = null;
    let readFailed = false;

    if (attemptId !== undefined) {
      const waiting = unsaved.get(attemptId);
      try {
        const stored = await store.getAttempt(attemptId);
        attempt = waiting ? { ...(stored ?? waiting), draft: waiting.draft } : stored;
      } catch (error) {
        if (!waiting) throw error;
        attempt = waiting;
      }
      if (!attempt || attempt.taskId !== taskId) return { kind: 'gone-attempt', taskId };
    } else {
      const waiting = findResumable([...unsaved.values()].reverse(), taskId, lang);
      try {
        attempt = waiting ?? findResumable(await store.listAttempts(), taskId, lang);
      } catch (error) {
        console.error(error);
        readFailed = true;
      }
    }

    if (!task) return { kind: 'gone-task', attemptId: attempt?.id ?? null };
    return { kind: 'write', task, attempt, lang: attempt?.lang ?? lang, readFailed };
  } catch (error) {
    console.error(error);
    return { kind: 'error' };
  }
}
