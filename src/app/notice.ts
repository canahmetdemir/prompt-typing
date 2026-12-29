/** Yazarken veya yanıt gelirken güncelleme bildirimi görünmez. */
export function updateNoticeVisible(s: { waiting: boolean; chunkFailed: boolean; busy: boolean }): boolean {
  return !s.busy && (s.waiting || s.chunkFailed);
}
