/** Server-sent events akışından olayların `data` metnini verir. */
export async function* readSse(chunks: AsyncIterable<Uint8Array>): AsyncGenerator<string> {
  const decoder = new TextDecoder();
  let buffer = '';
  let data: string[] = [];
  for await (const chunk of chunks) {
    // stream: true, parçalar arasında bölünen UTF-8 karakterlerini korur.
    buffer += decoder.decode(chunk, { stream: true });
    // Sondaki \r, bir sonraki parçadaki \n ile çift olabilir.
    const lines = buffer.split(/\r\n|\n|\r(?!$)/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (line.startsWith('data:')) data.push(line.slice(line.startsWith('data: ') ? 6 : 5));
      else if (line === '' && data.length > 0) {
        yield data.join('\n');
        data = [];
      }
    }
  }
  // Akış \r ile bittiyse son boş satır tamponda kalmıştır.
  if (buffer === '\r' && data.length > 0) yield data.join('\n');
}
