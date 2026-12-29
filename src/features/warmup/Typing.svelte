<script lang="ts">
  import { untrack } from 'svelte';
  import type { InputKind, Lang } from '../../contracts/base.ts';
  import type { EngineEvent } from '../../contracts/engine.ts';
  import type { SurfaceHandle } from '../../contracts/surface.ts';
  import { createSession } from '../../engine/index.ts';
  import { bindInput } from '../../input/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { TypingSurface } from '../../surface/index.ts';
  import { Button, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  interface Props {
    target: string;
    lang: Lang;
    skipHref: string;
    setBusy: (busy: boolean) => void;
    onfinish: (events: readonly EngineEvent[], inputKind: InputKind) => void;
  }
  const { target, lang, skipHref, setBusy, onfinish }: Props = $props();

  const t = $derived(pick(messages));
  const uid = $props.id();
  const descriptionId = `${uid}-target`;
  const kind: InputKind = window.matchMedia('(pointer: coarse)').matches ? 'touch' : 'physical';

  let field: HTMLTextAreaElement;
  let surface: SurfaceHandle | undefined;
  let session = createSession(untrack(() => target));
  let binding: ReturnType<typeof bindInput> | undefined;

  let left = $state(untrack(() => target.length));
  let blocked = $state(false);
  let focused = $state(true);
  let pending = $state<string | null>(null);

  function onEvent(event: EngineEvent): void {
    const step = session.apply(event);
    if (!step.accepted) return;
    surface?.update(step.changes, step.cursor);
    left = target.length - step.cursor;
    blocked = session.blocked;
    if (step.status === 'finished') {
      const detected = binding!.detectedKind();
      binding!.destroy();
      onfinish(session.log(), detected);
    } else {
      setBusy(step.status === 'running');
    }
  }

  function bind(): void {
    binding = bindInput(field, {
      kind,
      view: () => ({ typed: session.typed, blocked: session.blocked, remaining: target.slice(session.cursor) }),
      onEvent,
      onPending: (text) => (pending = text),
    });
  }

  function attach(node: HTMLTextAreaElement): () => void {
    field = node;
    // Girdi durumu tepkisel okumalara bağlanmasın.
    untrack(bind);
    node.focus({ preventScroll: true });
    focused = document.activeElement === node;
    return () => {
      binding?.destroy();
      setBusy(false);
    };
  }

  function restart(): void {
    binding?.destroy();
    session = createSession(target);
    field.value = '';
    surface?.reset();
    left = target.length;
    blocked = false;
    pending = null;
    setBusy(false);
    bind();
    field.focus();
  }
</script>

<Sheet class="grow">
  <div class="row between head">
    <h1>{t.instruction}</h1>
    <p class="muted">{t.left({ count: formatNumber(left), one: left === 1 })}</p>
  </div>

  <div class="typing grow" {lang}>
    <div class="target">
      <TypingSurface {target} {pending} {descriptionId} onReady={(handle) => (surface = handle)} />
      <textarea
        {@attach attach}
        aria-label={t.fieldLabel}
        aria-describedby={descriptionId}
        autocomplete="off"
        autocapitalize="off"
        autocorrect="off"
        spellcheck="false"
        onfocus={() => (focused = true)}
        onblur={() => (focused = false)}
      ></textarea>
    </div>
  </div>

  <p class="hint" role="status">{blocked ? t.blocked : focused ? '' : t.tapToType}</p>

  <div class="row between">
    <Button variant="quiet" size="sm" onclick={restart}>{t.restart}</Button>
    <Button variant="plain" size="sm" href={skipHref}>{t.skip}</Button>
  </div>
</Sheet>

<style>
  .head {
    font-size: 18px;
  }

  h1 {
    color: var(--muted);
    font-family: var(--font-ui);
    font-size: inherit;
    font-weight: 400;
    line-height: 1.5;
  }

  .head p {
    font-variant-numeric: tabular-nums;
  }

  .target {
    position: relative;
  }

  /* Görünmez girdi alanı metnin üstünde durur: metne dokununca klavye açılır. */
  textarea {
    position: absolute;
    /* Hücrelerin üstünde kalmalı; yoksa harfe tıklamak odaklamaz. */
    z-index: 3;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 0;
    opacity: 0;
    resize: none;
    /* 16px altı, iOS'ta odaklanınca sayfayı yakınlaştırır. */
    font-size: 16px;
    cursor: text;
  }

  .hint {
    min-height: 1.5em;
    font-weight: 600;
  }
</style>
