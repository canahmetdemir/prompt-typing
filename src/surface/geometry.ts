/** Metin katmanına göre hücre kutusu; y, kutunun dikey ortasıdır. */
export interface Box { x: number; y: number; w: number }
export interface Geometry {
  boxes: readonly Box[];
  rowOf: readonly number[];
  rowTops: readonly number[];
}

/** Hücreler belge sırasındadır; orta nokta yarım satırdan fazla inince yeni satır başlar. */
export function layoutRows(boxes: readonly Box[], lineHeight: number): Geometry {
  const rowOf: number[] = [];
  const rowTops: number[] = [];
  let center = -Infinity;
  for (const box of boxes) {
    if (box.y - center > lineHeight / 2) {
      center = box.y;
      rowTops.push(center - lineHeight / 2);
    }
    rowOf.push(rowTops.length - 1);
  }
  return { boxes, rowOf, rowTops };
}

/** En üstte görünecek satır; etkin satır görünümün üst yarısında kalır. */
export function firstVisibleRow(row: number, visibleRows: number, totalRows: number): number {
  if (totalRows <= visibleRows) return 0;
  return Math.max(0, row - Math.max(0, Math.floor(visibleRows / 2) - 1));
}

/** cursor hücre sayısına eşitse imleç son hücrenin hemen ardındadır. */
export function caretAt(geometry: Geometry, cursor: number): { x: number; row: number; w: number } | null {
  const { boxes, rowOf } = geometry;
  const i = Math.min(cursor, boxes.length - 1);
  const box = boxes[i];
  if (!box) return null;
  return { x: cursor > i ? box.x + box.w : box.x, row: rowOf[i]!, w: box.w };
}
