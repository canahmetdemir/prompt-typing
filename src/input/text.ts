// Emoji gibi BMP dışı kod noktaları tek konum tutmalı (hedef metinde konum = UTF-16 birimi).
const OUTSIDE_BMP = /[\uD800-\uDBFF][\uDC00-\uDFFF]|[\uD800-\uDFFF]/g;

export function sanitize(value: string): string {
  return value.normalize('NFC').replace(OUTSIDE_BMP, '\uFFFD');
}

export function commonPrefix(a: string, b: string): number {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return i;
}

/** Textarea'da olup oturuma henüz girmemiş kompozisyon metni; yoksa null. */
export function pendingText(value: string, typed: string): string | null {
  const next = sanitize(value);
  return next.slice(commonPrefix(next, typed)) || null;
}
