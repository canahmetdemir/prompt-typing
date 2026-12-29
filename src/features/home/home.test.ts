import { describe, expect, it } from 'vitest';
import type { Task } from '../../contracts/content.ts';
import type { Attempt } from '../../contracts/data.ts';
import { cardTasks, doneTaskIds, latestDraft, withoutPart } from './home.ts';

const task = (id: string, topic: Task['topic']) => ({ id, topic }) as Task;
const tasks = [task('m1', 'message'), task('m2', 'message'), task('l1', 'learn'), task('p1', 'plan'),
  task('w1', 'work'), task('c1', 'code'), task('m3', 'message')];
const attempt = (over: Partial<Attempt>) =>
  ({ id: 'a', taskId: 'm2', lang: 'tr', draft: null, versions: [], updatedAt: 1, ...over }) as Attempt;

describe('cardTasks', () => {
  it('takes one task from each other topic', () => {
    const cards = cardTasks(tasks, { topic: 'any', hero: tasks[0]!, lang: 'tr' }, [], () => 0);
    expect(cards.map((t) => t.id)).toEqual(['l1', 'p1', 'w1', 'c1']);
  });

  it('lists a whole topic without the hero, untried first', () => {
    const cards = cardTasks(tasks, { topic: 'message', hero: tasks[0]!, lang: 'tr' }, [attempt({})], () => 0);
    expect(cards.map((t) => t.id)).toEqual(['m3', 'm2']);
  });
});

it('marks only tasks with a saved version as done', () => {
  const done = doneTaskIds([attempt({}), attempt({ taskId: 'l1', versions: [{} as never] })]);
  expect([...done]).toEqual(['l1']);
});

it('picks the newest non-empty draft', () => {
  const drafts = [attempt({ id: '1', draft: 'a', updatedAt: 1 }), attempt({ id: '2', draft: '  ', updatedAt: 3 }),
    attempt({ id: '3', draft: 'b', updatedAt: 2 })];
  expect(latestDraft(drafts)?.id).toBe('3');
  expect(latestDraft([attempt({})])).toBeNull();
});

describe('withoutPart', () => {
  const text = 'Aim. Story. Wish. Tone.';
  const marks = [
    { start: 0, end: 4, kind: 'goal' as const }, { start: 5, end: 11, kind: 'context' as const },
    { start: 12, end: 17, kind: 'result' as const }, { start: 18, end: 23, kind: 'form' as const },
  ];

  it('cuts the result sentence and shifts the later marks', () => {
    const holed = withoutPart(text, marks)!;
    expect(holed.text).toBe('Aim. Story.  Tone.');
    expect(holed.at).toBe(12);
    expect(holed.text.slice(holed.marks[2]!.start, holed.marks[2]!.end)).toBe('Tone.');
  });

  it('skips a sentence that also carries another part', () => {
    const shared = [...marks, { start: 12, end: 17, kind: 'limits' as const }];
    expect(withoutPart(text, shared)?.kind).toBe('context');
  });
});
