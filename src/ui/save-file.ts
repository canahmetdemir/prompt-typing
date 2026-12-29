/** Metni kullanıcının cihazına dosya olarak indirir. */
export function saveFile(name: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // Bazı tarayıcılar indirmeyi tıklamadan sonra başlatır.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
