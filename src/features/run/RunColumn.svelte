<script lang="ts">
  import type { Lang } from '../../contracts/base.ts';
  import type { AttemptVersion } from '../../contracts/data.ts';
  import { providerName, textPath } from '../../connect/index.ts';
  import { kindsAt, type SentenceRange } from '../../domain/index.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import { Button, Loading, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  interface Props {
    title: string;
    version: AttemptVersion;
    lang: Lang;
    added: readonly SentenceRange[];
    /** Akan veya yarıda kalmış cevap; saklanan cevabın yerine gösterilir. */
    partial: string | null;
    running: boolean;
    runningName: string;
    /** Seçili sağlayıcı kendi sunucusu: ücretten söz edilmez. */
    free: boolean;
    unsaved: boolean;
    canRun: boolean;
    busy: boolean;
    onrun: () => void;
    onstop: (event: MouseEvent) => void;
  }

  const {
    title, version, lang, added, partial, running, runningName, free, unsaved, canRun, busy, onrun, onstop,
  }: Props = $props();
  const t = $derived(pick(messages));
  const output = $derived(version.output);

  const pieces = $derived.by(() => {
    const out: { text: string; added: boolean; kind?: string }[] = [];
    let from = 0;
    for (const range of added) {
      out.push({ text: version.text.slice(from, range.start), added: false });
      out.push({ text: version.text.slice(range.start, range.end), added: true, kind: kindsAt(version.marks, range)[0] });
      from = range.end;
    }
    out.push({ text: version.text.slice(from), added: false });
    return out;
  });

  // Basılan düğme kalktığında odak sütunda kalsın.
  let hadFocus = false;
  const stopFocus = (node: HTMLElement) => {
    node.querySelector('button')?.focus();
    hadFocus = true;
    return () => {
      queueMicrotask(() => {
        if (!hadFocus || document.activeElement !== document.body) return;
        hadFocus = false;
        const heading = actions?.closest('section')?.querySelector('h2');
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      });
    };
  };
  let actions = $state<HTMLElement>();
</script>

<Sheet class="run-column">
  <SectionTitle>{title}</SectionTitle>
  <p class="prompt" {lang}>
    {#each pieces as piece, i (i)}{#if piece.added}<mark data-kind={piece.kind}
          >{piece.text}<span class="sr-only" lang={uiLang()}> {t.added}</span></mark>{:else}{piece.text}{/if}{/each}
  </p>

  {#if partial !== null}
    {#if partial}<div class="answer" {lang}>{partial}</div>{/if}
    {#if !running}<p class="muted">{t.partial}</p>{/if}
  {:else if output}
    <div class="answer" {lang}>{output.text}</div>
    {#if output.truncated}<p class="cut">{t.cut}</p>{/if}
    <p class="muted">
      {t.wrote({
        name: providerName(output.source.provider), model: output.source.model,
        own: textPath(output.source.provider) === 'own',
      })}
    </p>
    {#if unsaved}<p class="cut" role="alert">{t.notSaved}</p>{/if}
  {/if}

  <div class="push-end row" bind:this={actions}>
    {#if running}
      <Loading label={t.running({ name: runningName })} />
      <span {@attach stopFocus}><Button variant="quiet" onclick={onstop}>{t.stop}</Button></span>
    {:else if canRun}
      {#if output}
        <Button variant="plain" disabled={busy} onclick={onrun}>{t.rerun}</Button>
        <span class="muted">{t.rerunNote({ free })}</span>
      {:else}
        <Button disabled={busy} onclick={onrun}>{t.run}</Button>
      {/if}
    {/if}
  </div>
</Sheet>

<style>
  :global(.run-column) {
    flex: 1 1 420px;
  }

  .prompt {
    padding: 16px 20px;
    border-radius: var(--radius-chip);
    background: var(--soft);
    font-size: 18px;
    font-weight: 500;
    white-space: pre-wrap;
    overflow-wrap: break-word;
  }

  mark {
    background: transparent;
    color: inherit;
    text-decoration: underline 3px;
    text-underline-offset: 4px;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }

  mark[data-kind] {
    padding: 2px 7px;
    border-radius: var(--radius-mark);
    background: var(--tone);
    color: var(--on-tone);
    text-decoration: none;
    forced-color-adjust: none;
  }

  .answer {
    font-size: 18px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }

  .cut {
    color: var(--alarm);
    font-weight: 700;
  }
</style>
