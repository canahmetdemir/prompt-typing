<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Topic } from '../contracts/base.ts';
  import type { PointKind } from '../contracts/content.ts';
  import TopicArt from './TopicArt.svelte';

  interface Props {
    /** Zemin rengi: kind veya topic'ten biri. */
    kind?: PointKind;
    topic?: Topic;
    art?: Topic;
    artSize?: 'sm' | 'md' | 'lg';
    /** hero: yüksek ve dikey ortalı; compact: görev ekranındaki kısa bant. */
    layout?: 'default' | 'hero' | 'compact';
    /** Kalan yüksekliği doldurur. */
    fill?: boolean;
    children: Snippet;
  }

  const { kind, topic, art, artSize = 'md', layout = 'default', fill = false, children }: Props = $props();
</script>

<section class={['toned', layout, { fill }]} data-kind={kind} data-topic={topic}>
  <div class="body">{@render children()}</div>
  {#if art}
    <div class={['art', artSize]}><TopicArt topic={art} /></div>
  {/if}
</section>

<style>
  section {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 16px 40px;
    position: relative;
    overflow: clip;
    padding: var(--pad-band);
    border-radius: var(--radius-band);
  }

  .body {
    display: flex;
    flex: 1 1 300px;
    flex-direction: column;
    align-items: flex-start;
    gap: 16px;
    min-width: 0;
  }

  .hero {
    min-height: min(520px, 62vh);
  }

  .hero .body {
    justify-content: center;
    gap: 24px;
  }

  .compact {
    padding-block: clamp(22px, 2.4vw, 34px);
  }

  .fill {
    flex: 1;
  }

  /* Çizim bandın alt kenarına oturur. */
  .art {
    align-self: flex-end;
    margin-bottom: calc(-1 * var(--pad-band));
  }

  .compact .art {
    margin-bottom: calc(-1 * clamp(22px, 2.4vw, 34px));
  }

  .sm { flex: 0 1 230px; max-width: 230px; }
  .md { flex: 0 1 300px; max-width: 300px; }
  .lg { flex: 0 1 430px; max-width: 430px; }

  .art {
    width: 100%;
  }
</style>
