<script lang="ts">
  import { onMount } from 'svelte';
  import type { CellChange } from '../contracts/engine.ts';
  import type { SurfaceProps } from '../contracts/surface.ts';
  import { caretAt, firstVisibleRow, layoutRows, type Box, type Geometry } from './geometry.ts';
  import { buildLines } from './model.ts';

  let { target, pending, descriptionId, onReady }: SurfaceProps = $props();

  const model = $derived(buildLines(target));

  // İmleç, hedefi anlatan textarea odakta değilse "uzakta" görünür.
  let away = $state(false);

  function syncFocus(): void {
    const field = document.querySelector(`[aria-describedby~="${CSS.escape(descriptionId)}"]`);
    away = field !== null && (document.activeElement !== field || !document.hasFocus());
  }

  let view: HTMLDivElement;
  let layer: HTMLDivElement;
  let text: HTMLDivElement;
  let caret: HTMLDivElement;

  // Bilerek $state değil: tuş başına yalnızca değişen hücreye dokunulur.
  let cells: HTMLElement[] = [];
  let geometry: Geometry = layoutRows([], 1);
  let cursor = 0;
  let current: HTMLElement | undefined;
  let lineHeight = 0;
  let visibleRows = 1;
  let overflows = false;
  let scrolled = 0;

  /** Yalnızca yazar, yerleşim okumaz. */
  function place(): void {
    const cell = cells[cursor];
    if (cell !== current) {
      current?.removeAttribute('data-cur');
      cell?.setAttribute('data-cur', '');
      current = cell;
    }
    const at = caretAt(geometry, cursor);
    if (!at) return;
    const top = geometry.rowTops[at.row]!;
    caret.style.width = `${at.w || lineHeight / 4}px`;
    caret.style.height = `${lineHeight}px`;
    caret.style.transform = `translate3d(${at.x}px, ${top}px, 0)`;

    const first = overflows ? firstVisibleRow(at.row, visibleRows, geometry.rowTops.length) : 0;
    const shift = first ? geometry.rowTops[first]! - geometry.rowTops[0]! : 0;
    if (shift !== scrolled) {
      scrolled = shift;
      layer.style.transform = `translate3d(0, ${-shift}px, 0)`;
    }
  }

  /** Bütün yerleşim okumaları buradadır; tuş işleyicisinden çağrılmaz. */
  function measure(): void {
    lineHeight = parseFloat(getComputedStyle(text).lineHeight) || 1;
    const origin = layer.getBoundingClientRect();
    const boxes: Box[] = cells.map((cell) => {
      const r = cell.getClientRects()[0];
      if (!r) return { x: 0, y: 0, w: 0 };
      // Satır sonunda asılı kalan boşluk görünümün dışına taşmasın.
      const x = Math.min(r.left - origin.left, origin.width - r.width);
      return { x, y: r.top + r.height / 2 - origin.top, w: r.width };
    });
    geometry = layoutRows(boxes, lineHeight);
    overflows = layer.offsetHeight > view.clientHeight + 1;
    visibleRows = Math.max(1, Math.floor((view.clientHeight + 1) / lineHeight));
    place();
  }

  function paint({ index, state, extras, got }: CellChange): void {
    const cell = cells[index];
    if (!cell) return;
    cell.dataset.s = state;
    cell.dataset.x = String(extras);
    if (got === null) delete cell.dataset.got;
    else cell.dataset.got = got;
  }

  const handle = {
    update(changes: readonly CellChange[], next: number): void {
      for (const change of changes) paint(change);
      cursor = next;
      place();
    },
    reset(): void {
      for (let index = 0; index < cells.length; index++) paint({ index, state: 'pending', extras: 0, got: null });
      cursor = 0;
      place();
    },
  };

  // Metin değişince {#key} DOM'u yeniden kurar.
  $effect(() => {
    void model;
    cells = [...text.querySelectorAll<HTMLElement>('[data-i]')];
    cursor = 0;
    current = undefined;
    measure();
  });

  onMount(() => {
    const observer = new ResizeObserver(measure);
    observer.observe(layer);
    observer.observe(view);
    let alive = true;
    void document.fonts.ready.then(() => alive && measure());
    document.fonts.addEventListener('loadingdone', measure);
    // focusout anında yeni odak henüz belli değildir.
    const later = () => queueMicrotask(() => alive && syncFocus());
    const events = [[document, 'focusin'], [document, 'focusout'], [window, 'focus'], [window, 'blur']] as const;
    for (const [on, type] of events) on.addEventListener(type, later);
    onReady(handle);
    later();
    return () => {
      alive = false;
      for (const [on, type] of events) on.removeEventListener(type, later);
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', measure);
    };
  });
</script>

<div class={['surface', { away }]}>
  <div class="description" id={descriptionId}>
    <p translate="no">{target}</p>
  </div>
  <div class="view" bind:this={view} aria-hidden="true">
    <div class="layer" bind:this={layer}>
      <div class="caret" data-mode={away ? 'away' : pending ? 'dead' : 'on'} bind:this={caret}>
        {#if pending}<span class="pending">{pending}</span>{/if}
      </div>
      <!-- Aralarına boşluk girmemeli: pre-wrap onu metin sayar. -->
      <div class="text" translate="no" bind:this={text}
        >{#key model}{#each model as line, n (n)}<div class="line"
            >{#each line as group, g (g)}<span class={{ word: group.word }}
                >{#each group.cells as cell (cell.i)}<span
                    class={['cell', target[cell.i] === '\n' && 'newline']}
                    data-i={cell.i}
                    data-s="pending"
                    data-x="0">{cell.ch}</span
                  >{/each}</span
              >{/each}</div
          >{/each}{/key}</div
      >
    </div>
  </div>
</div>

<style>
  .surface { position: relative; }

  .description p { margin: 0; }

  .description {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: pre-wrap;
  }

  /* Pencere tam satır yüksekliğine yuvarlanır; yarım satır görünmez. */
  .view {
    overflow: clip;
    font-size: var(--text-warmup);
    line-height: 1.5;
    max-height: max(round(down, 58vh, 1.5em), 4.5em);
  }

  .layer {
    position: relative;
    transition: transform 120ms ease-out;
  }

  .text {
    max-width: 31em;
    font-family: var(--font-ui);
    font-weight: 500;
    font-variant-ligatures: none;
    font-kerning: none;
    letter-spacing: -0.015em;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    color: var(--ink);
  }

  .line { min-height: 1.5em; }

  .line + .line { margin-top: 0.4em; }

  .word {
    display: inline-block;
    max-width: 100%;
  }

  /* Durum öznitelikleri elle yazıldığı için :global; yoksa Svelte kuralları budar. */
  .cell {
    position: relative;
    z-index: 1;
  }

  .newline { color: var(--muted); }
  .cell:global([data-s='correct']) { color: var(--muted); }

  /* İmleç bloğunun rengi iki temada aynı olduğu için üstündeki yazı da aynıdır. */
  .surface:not(.away) .cell:global([data-cur]) { color: var(--on-colour); }

  .cell:global([data-s='wrong']) {
    color: var(--alarm);
    text-decoration: underline wavy 3px;
    text-underline-offset: 0.18em;
    text-decoration-skip-ink: none;
  }

  .cell:global([data-s='skipped']) { color: var(--alarm); }

  .cell:global([data-s='skipped'])::before {
    content: '';
    position: absolute;
    inset: 0.06em 0;
    outline: 2px dashed var(--alarm);
    outline-offset: -1px;
  }

  /* Fazla karakter: hücrenin solunda çubuk ve sayı; genişlik değişmez. */
  .cell:global([data-x]:not([data-x='0']))::after {
    content: '+' attr(data-x);
    position: absolute;
    top: -0.6em;
    left: -1.5px;
    border-left: 3px solid var(--alarm);
    padding: 0 0.2em;
    font: 700 0.45em/1.2 var(--font-ui);
    white-space: pre;
    color: var(--alarm);
    background-color: var(--sheet);
  }

  .caret {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
  }

  /* Satırdan kısa blok: yalnızca harfin arkası boyanır. */
  .caret::before {
    content: '';
    position: absolute;
    inset: 0.16em 0;
    border-radius: 5px;
    background-color: var(--kind-goal);
    box-shadow: inset 0 -0.13em 0 var(--ink);
  }

  /* Ölü tuş bekliyor: dolgu yok, ortası kesik alt çizgi ve bekleyen karakter. */
  .caret[data-mode='dead']::before {
    background-color: transparent;
    box-shadow: none;
    background-image: linear-gradient(90deg, var(--ink) 34%, transparent 0 66%, var(--ink) 0);
    background-position: 0 100%;
    background-size: 100% 4px;
    background-repeat: no-repeat;
  }

  /* Odak dışarıda: dolgusuz, kesik çerçeve. */
  .caret[data-mode='away']::before {
    box-sizing: border-box;
    border: 2px dashed var(--ink);
    background-color: transparent;
    box-shadow: none;
  }

  @media (forced-colors: active) {
    .caret::before { border-bottom: 4px solid CanvasText; }
  }

  .pending {
    position: absolute;
    z-index: 2;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    font: 750 1em/1 var(--font-ui);
    white-space: pre;
    color: var(--ink);
  }

  @media (prefers-reduced-motion: reduce) {
    .layer { transition: none; }
  }
</style>
