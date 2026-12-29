import type { AiModel } from '../contracts/ai.ts';

/** Bundan uzun listede süzme kutusu çıkar. */
export const FILTER_FROM = 26;

/** Ada veya kimliğe göre süzer; seçili model, seçim kaybolmasın diye listede kalır. */
export function filterModels(models: readonly AiModel[], query: string, selected: string): readonly AiModel[] {
  const words = query.toLocaleLowerCase('en').split(/\s+/).filter(Boolean);
  if (words.length === 0) return models;
  return models.filter(({ id, label }) => {
    const text = `${label} ${id}`.toLocaleLowerCase('en');
    return id === selected || words.every((word) => text.includes(word));
  });
}
