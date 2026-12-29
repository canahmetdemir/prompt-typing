<script lang="ts">
  import type { PointKind, TextMark } from '../contracts/content.ts';
  import { pick } from '../i18n/index.ts';
  import GapChip from './GapChip.svelte';
  import { kindLabels } from './labels.ts';
  import { segments } from './segments.ts';
  import { kindFill } from './tone.ts';

  interface Gap { at: number; label: string; href?: string; onclick?: () => void }
  interface Props {
    text: string;
    marks: readonly TextMark[];
    /** Eksik parça çağrıları; `at` metindeki konum, sonuna eklemek için text.length. */
    gaps?: readonly Gap[];
    lang?: string;
  }

  const { text, marks, gaps = [], lang }: Props = $props();
  const names = $derived(pick(kindLabels));

  // Çağrının düştüğü yerde bölüm de kesilsin diye boş işaret gibi eklenir.
  const parts = $derived(segments(text, [
    ...marks, ...gaps.map((g) => ({ start: g.at, end: g.at, kind: 'goal' as PointKind })),
  ]));
  const at = (position: number) => gaps.filter((g) => g.at === position);
  const labels = (kinds: readonly PointKind[]) => kinds.map((k) => names[k]).join(', ');
</script>

{#snippet chips(position: number)}
  {#each at(position) as gap, i (i)}<span class="gap"><GapChip label={gap.label} href={gap.href} onclick={gap.onclick} /></span>{/each}
{/snippet}

<p class="prose" {lang}>
  {#each parts as part (part.start)}{@render chips(part.start)}{#if part.kinds.length}<mark
        style:background-image={kindFill(part.kinds)}
      >{part.text}<span class="sr-only"> ({labels(part.kinds)})</span></mark>{:else}{part.text}{/if}{/each}{@render chips(text.length)}
</p>

<style>
  p {
    white-space: pre-wrap;
  }

  .gap {
    margin-inline: 0.15em;
  }

  mark {
    padding: 2px 7px;
    border-radius: var(--radius-mark);
    background-color: transparent;
    color: var(--on-colour);
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
    forced-color-adjust: none;
  }
</style>
