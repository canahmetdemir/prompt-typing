import type { Lang, Localized, Topic } from './base.ts';

/** Bir isteğin parçaları; her birinin arayüzde sabit bir rengi vardır. Sıra gösterim sırasıdır. */
export const POINT_KINDS = ['goal', 'context', 'result', 'form', 'limits'] as const;
export type PointKind = (typeof POINT_KINDS)[number];

/** Metindeki [start, end) aralığının taşıdığı parça. Aynı aralık birden çok parça taşıyabilir. */
export interface TextMark { start: number; end: number; kind: PointKind }

/** İyi bir isteğin bu görevde belirtmesi beklenen parça; bir görevde her parça en çok bir kez geçer. */
export interface TaskPoint {
  kind: PointKind;
  /** Kullanıcıya sorulan kısa soru, ör. "Mağazadan ne istiyorsun?" */
  hint: Localized;
}

export interface Task {
  id: string; rev: number; topic: Topic;
  /** Durumu anlatan büyük başlık, ör. "Lamban on gündür yolda". */
  title: Localized;
  /** Görev kartındaki tek satır. */
  summary: Localized;
  situation: Localized;
  points: readonly TaskPoint[];               // POINT_KINDS sırasıyla
  /** Isınmada yazılan ve karşılaştırmada gösterilen örnek. */
  example: Localized;
  exampleMarks: Readonly<Record<Lang, readonly TextMark[]>>;
  exampleHash: Localized;
}
export interface Catalog { tasks: readonly Task[] }
