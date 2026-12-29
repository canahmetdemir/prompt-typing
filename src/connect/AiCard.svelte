<!-- Yapay zekâ ekranlarının ortak durum kartı: başlık, açıklama, eylemler ve isteğe bağlı kopyalama. -->
<script lang="ts">
  import { untrack, type Snippet } from 'svelte';
  import { defineMessages, pick } from '../i18n/index.ts';
  import { BigTitle, Button, SectionTitle, Sheet } from '../ui/index.ts';

  interface Props {
    /** 1: ekranın tek büyük başlığı bu karttadır. */
    level?: 1 | 2;
    title: string;
    body?: string;
    alarm?: boolean;
    /** text yalnızca düğmeye basılınca çağrılır. */
    copy?: { label: string; text: () => string };
    children?: Snippet;
    actions?: Snippet;
  }

  const { level = 2, title, body, alarm = false, copy, children, actions }: Props = $props();

  const messages = defineMessages(
    { copied: 'Kopyalandı.', manual: 'Panoya yazılamadı. Metni buradan seçip kopyala.' },
    { copied: 'Copied.', manual: 'The clipboard was refused. Select the text here and copy it.' },
  );
  const t = $derived(pick(messages));

  let result = $state.raw<{ title: string; fallback: string | null } | null>(null);
  const copied = $derived(result?.title === title ? result : null);

  async function copyText() {
    const text = copy!.text();
    try {
      await navigator.clipboard.writeText(text);
      result = { title, fallback: null };
    } catch {
      result = { title, fallback: text };
    }
  }

  let root = $state<HTMLElement>();
  let shown: string | null = null;
  // Durum değişip odaktaki düğme kalkınca odak sayfanın başına düşmesin.
  $effect(() => {
    const next = title;
    untrack(() => {
      if (shown !== null && shown !== next && document.activeElement === document.body) {
        const heading = root?.querySelector<HTMLElement>('h1, h2');
        if (heading) {
          heading.tabIndex = -1;
          heading.focus({ preventScroll: true });
        }
      }
      shown = next;
    });
  });

  const select = (node: HTMLTextAreaElement) => {
    node.focus();
    node.select();
  };
</script>

<Sheet>
  <div class={['card', { alarm }]} bind:this={root}>
    {#if level === 1}
      <BigTitle size="md">{title}</BigTitle>
    {:else}
      <SectionTitle size="md" tone={alarm ? 'alarm' : 'ink'}>{title}</SectionTitle>
    {/if}
    {#if body}<p class="body">{body}</p>{/if}
    {@render children?.()}
    {#if actions || copy}
      <div class="row">
        {@render actions?.()}
        {#if copy}<Button variant="quiet" onclick={copyText}>{copy.label}</Button>{/if}
      </div>
    {/if}
    <p role="status">{copied && copied.fallback === null ? t.copied : ''}</p>
    {#if copied?.fallback}
      <label>
        <span>{t.manual}</span>
        <textarea readonly rows="8" value={copied.fallback} {@attach select}></textarea>
      </label>
    {/if}
  </div>
</Sheet>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: 14px;
    min-width: 0;
  }

  .alarm :global(h1) {
    color: var(--alarm);
  }

  .body {
    max-width: 60ch;
    font-size: 18px;
  }

  p[role='status']:empty {
    position: absolute;
  }

  label {
    display: flex;
    flex-direction: column;
    gap: 6px;
    font-weight: 700;
  }

  textarea {
    width: 100%;
    padding: 14px 16px;
    border: 2px solid var(--control-line);
    border-radius: var(--radius-control);
    background: var(--sheet);
    color: var(--ink);
    font-weight: 400;
    resize: vertical;
  }
</style>
