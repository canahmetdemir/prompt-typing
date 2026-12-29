import type { CellChange } from './engine.ts';

export interface SurfaceProps {
  target: string;                                         // satırlar '\n' ile ayrılır
  /** Askıdaki kompozisyon metni; imleç "bekliyor" biçimini alır. */
  pending: string | null;
  descriptionId: string;                                  // textarea'nın aria-describedby hedefi
  onReady: (handle: SurfaceHandle) => void;
}
export interface SurfaceHandle {
  update(changes: readonly CellChange[], cursor: number): void;
  reset(): void;
}
