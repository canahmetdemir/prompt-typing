<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { PointKind } from '../contracts/content.ts';

  interface Props {
    /** Verilirse yüzey parçanın rengini alır (yorum notları). */
    kind?: PointKind;
    /** note: yan sütundaki küçük kart. */
    size?: 'md' | 'note';
    /** Verilirse <aside> veya <div> olarak da çizilebilir. */
    as?: 'section' | 'div' | 'aside';
    label?: string;
    class?: string;
    children: Snippet;
  }

  const { kind, size = 'md', as = 'section', label, class: extra, children }: Props = $props();
</script>

<svelte:element this={as} class={['sheet', size, kind && 'toned', extra]} data-kind={kind} aria-label={label}>
  {@render children()}
</svelte:element>

<style>
  .sheet {
    display: flex;
    flex-direction: column;
    gap: var(--gap-sheet);
    min-width: 0;
  }

  .sheet:not(.toned) {
    background: var(--sheet);
  }

  .md {
    padding: var(--pad-surface);
    border-radius: var(--radius-band);
  }

  .note {
    gap: 6px;
    padding: 20px 24px 22px;
    border-radius: var(--radius-tile);
    font-size: 18px;
  }
</style>
