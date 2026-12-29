// Yeni klavye veya tarayıcı kaydıyla değişebilecek varsayımlar. Başka dosyaya dağıtılmaz.
import type { RawInputEvent } from '../contracts/input.ts';

/** Ölü tuşun keydown'u bu adla gelir. */
export const DEAD_KEY = 'Dead';
const TEXT_KEYS: readonly string[] = ['Enter', DEAD_KEY, 'Process', 'Unidentified'];
const MODIFIER_KEYS: readonly string[] = ['Shift', 'Control', 'Alt', 'AltGraph', 'Meta', 'CapsLock'];

export function isModifierKey(key: string): boolean {
  return MODIFIER_KEYS.includes(key);
}

/** Bu basış karakter üretebilir mi? Yalnızca zaman kuyruğu içindir; karakter kabulünü etkilemez. */
export function producesText(raw: RawInputEvent): boolean {
  const key = raw.key ?? '';
  // Cmd+V veya Ctrl+A metin üretmez; AltGr Ctrl+Alt görünebildiği için Alt varsa sayılır.
  if (raw.meta || (raw.ctrl && !raw.alt && !raw.altGraph)) return false;
  return TEXT_KEYS.includes(key) || [...key].length === 1;
}

/** macOS basılı tutma menüsünün seçimi insertReplacementText sayılır. */
const BLOCKED_INPUT_TYPES: readonly string[] = [
  'insertFromPaste', 'insertFromDrop', 'insertFromYank', 'insertReplacementText', 'historyUndo', 'historyRedo',
];

export function isBlockedInputType(inputType: string): boolean {
  return BLOCKED_INPUT_TYPES.includes(inputType);
}

export function isCompositionInputType(inputType: string): boolean {
  return inputType === 'insertCompositionText' || inputType === 'insertFromComposition';
}

/**
 * Safari commit tuşunun keydown'unu compositionend'den sonra yollayabilir. Bu durumda
 * ölü tuş + harf iki karakter verirken kuyrukta yalnızca Dead bulunur; toplu ekleme değildir.
 */
export function isLateCommitKey(chars: number, keys: readonly { key: string }[]): boolean {
  return chars === 2 && keys.length === 1 && keys[0]?.key === DEAD_KEY;
}
