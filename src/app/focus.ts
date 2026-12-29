/**
 * Ekran ana başlığı çizilince (parça veya veri sonradan gelse de) odağı oraya taşır.
 * Ekran odağı kendisi aldıysa (ör. yazma alanı) dokunmaz.
 */
export function focusHeading(container: Element): () => void {
  const observer = new MutationObserver(() => attempt());
  function attempt(): void {
    const heading = container.querySelector('h1');
    if (!heading && !container.contains(document.activeElement)) return;
    observer.disconnect();
    if (!heading || container.contains(document.activeElement)) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
  }
  observer.observe(container, { childList: true, subtree: true });
  queueMicrotask(attempt);
  return () => observer.disconnect();
}
