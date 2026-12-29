export interface Cell { i: number; ch: string }
/** word: satır sonunda bölünmeden alt satıra geçen boşluksuz öbek. */
export interface Group { word: boolean; cells: Cell[] }

/** Her satır bir paragraftır; hedefin her konumuna tam bir hücre düşer. */
export function buildLines(target: string): Group[][] {
  let line: Group[] = [];
  const lines = [line];
  for (let i = 0; i < target.length; i++) {
    const ch = target[i]!;
    const last = line.at(-1);
    if (ch === '\n') {
      // Satır sonu işareti tek başına alt satıra düşmesin diye son öbeğe eklenir.
      if (last) last.cells.push({ i, ch: '↵' });
      else line.push({ word: false, cells: [{ i, ch: '↵' }] });
      lines.push((line = []));
      continue;
    }
    const word = ch !== ' ';
    if (last?.word === word) last.cells.push({ i, ch });
    else line.push({ word, cells: [{ i, ch }] });
  }
  return lines;
}
