<script lang="ts">
  import type { Topic } from '../contracts/base.ts';
  import TopicArt from './TopicArt.svelte';

  interface Props {
    topic: Topic; title: string; summary: string; href: string;
    /** Başlık ve özet arayüzden başka dildeyse. */
    lang?: string;
    /** Özetin altında kısa durum notu. */
    note?: string;
  }
  const { topic, title, summary, href, lang, note }: Props = $props();
</script>

<a class="toned" data-topic={topic} {href}>
  <span class="text">
    <strong {lang}>{title}</strong>
    <span {lang}>{summary}</span>
    {#if note}<span class="note">{note}</span>{/if}
  </span>
  <span class="art"><TopicArt {topic} /></span>
</a>

<style>
  a {
    display: flex;
    flex: 1 1 250px;
    flex-direction: column;
    justify-content: space-between;
    gap: 18px;
    min-width: 0;
    overflow: clip;
    padding: 24px 24px 0;
    border-radius: var(--radius-band);
    text-decoration: none;
  }

  a:focus-visible {
    outline-color: var(--ink);
  }

  .text {
    display: flex;
    flex-direction: column;
    gap: 6px;
    overflow-wrap: break-word;
  }

  strong {
    font-family: var(--font-display);
    font-size: 27px;
    line-height: 1.05;
  }

  .note {
    font-size: 15px;
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .art {
    align-self: flex-end;
    width: 62%;
    max-width: 200px;
  }
</style>
