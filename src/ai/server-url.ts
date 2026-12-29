/**
 * Kullanıcının yazdığı sunucu adresini kök adrese çevirir; kabul edilemiyorsa null.
 * Yalnız makine adı verilirse /v1 eklenir.
 */
export function normalizeServerUrl(input: string): string | null {
  const text = input.trim();
  if (text === '' || /[\s?#\\]/.test(text)) return null;
  const full = /^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url: URL;
  try {
    url = new URL(full);
  } catch {
    return null;
  }
  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || url.username || url.password) return null;
  const path = url.pathname.replace(/\/+$/, '');
  return url.origin + (path || '/v1');
}
