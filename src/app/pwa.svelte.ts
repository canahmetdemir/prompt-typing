import { Workbox } from 'workbox-window';
import { isBusy } from './services.svelte.ts';

let waiting = $state(false);
let chunkFailed = $state(false);
let workbox: Workbox | null = null;
let accepted = false;
let workerWaiting = false;

export function updateState(): { waiting: boolean; chunkFailed: boolean } {
  return { waiting, chunkFailed };
}

export function reportChunkFailure(): void {
  chunkFailed = true;
}

function reloadIfIdle(): void {
  if (!isBusy()) location.reload();
}

export function acceptUpdate(): void {
  if (!workbox || !workerWaiting) {
    location.reload();
    return;
  }
  accepted = true;
  workbox.messageSkipWaiting();
  // Sayfayı denetleyen çalışan yoksa "controlling" hiç gelmez.
  setTimeout(reloadIfIdle, 3000);
}

export function startPwa(): void {
  window.addEventListener('vite:preloadError', reportChunkFailure);
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  workbox = new Workbox('/sw.js');
  workbox.addEventListener('waiting', () => {
    workerWaiting = true;
    waiting = true;
  });
  workbox.addEventListener('controlling', (event) => {
    if (!event.isUpdate) return;
    workerWaiting = false;
    // Başka sekme onayladıysa bu sekme kendiliğinden yenilenmez.
    if (accepted) reloadIfIdle();
    else waiting = true;
  });
  workbox.register().catch((error: unknown) => console.warn(error));
}
