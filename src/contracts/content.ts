import type { Localized, Topic } from './base.ts';

/** İyi bir isteğin bu görevde belirtmesi beklenen nokta. */
export interface TaskPoint { id: string; label: Localized }

export interface Task {
  id: string; rev: number; topic: Topic;
  title: Localized;
  situation: Localized;
  points: readonly TaskPoint[];
  /** Isınmada yazılan ve karşılaştırmada gösterilen örnek. */
  example: Localized;
  exampleHash: Localized;
}
export interface Catalog { tasks: readonly Task[] }
