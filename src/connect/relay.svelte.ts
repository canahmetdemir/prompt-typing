// NVIDIA geçidi yalnız yerel çalıştırmada açıktır; sunucu /relay/status ile bildirir.
let nvidia = $state<boolean | null>(null);
let pending: Promise<boolean> | null = null;

/** Yanıt yoksa, hatalıysa veya JSON değilse (ör. index.html) geçit kapalı sayılır. */
export async function readRelayStatus(fetchFn: typeof fetch): Promise<boolean> {
  try {
    const response = await fetchFn('/relay/status', { cache: 'no-store', credentials: 'omit' });
    if (!response.ok) return false;
    const body = (await response.json()) as { nvidia?: unknown } | null;
    return body?.nvidia === true;
  } catch {
    return false;
  }
}

/** Sayfa başına bir kez sorar; yalnızca sağlayıcı listesi gereken yerlerden çağrılır. */
export function loadRelayStatus(): Promise<boolean> {
  return (pending ??= readRelayStatus((input, init) => fetch(input, init)).then((on) => (nvidia = on)));
}

/** null: henüz bilinmiyor. */
export const relayOn = (): boolean | null => nvidia;
