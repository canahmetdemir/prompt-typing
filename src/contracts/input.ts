import type { InputKind } from './base.ts';
import type { EngineEvent } from './engine.ts';

export interface RawInputEvent {
  type: 'keydown' | 'beforeinput' | 'input' | 'compositionstart' | 'compositionend' | 'blur';
  t: number;                       // event.timeStamp
  value: string;                   // olay anındaki textarea değeri
  key?: string; code?: string; repeat?: boolean;
  altGraph?: boolean; ctrl?: boolean; alt?: boolean; meta?: boolean; shift?: boolean;
  inputType?: string; data?: string | null; isComposing?: boolean; cancelable?: boolean;
}
export interface MapperView {     // oturumdan okunur
  typed: string; blocked: boolean;
  remaining: string;               // hedefin imleçten sonraki kısmı
}
export interface MapperDecision {
  prevent: boolean;                // preventDefault çağır
  events: readonly EngineEvent[];
}
export interface InputMapper {
  handle(raw: RawInputEvent, view: MapperView): MapperDecision;
  detectedKind(): InputKind;       // o ana kadarki kanıta göre
}
export interface InputFixture {    // tests/fixtures/input/*.json
  id: string;                      // ör. "macos-chromium-tr-q-letters"
  os: string; browser: string; layout: string; keyboard: InputKind;
  target: string;
  raw: RawInputEvent[];
  expectedTyped: string;
}
