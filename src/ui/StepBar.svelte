<script lang="ts">
  import { pick } from '../i18n/index.ts';
  import { uiMessages } from './labels.ts';

  interface Props {
    /** 0 Görev, 1 İşaretle, 2 Karşılaştır. */
    current: 0 | 1 | 2;
    /** Tamamlanmış bir adımın bağlantısı; verilmeyen adım düz metindir. */
    hrefs?: readonly (string | undefined)[];
  }

  const { current, hrefs = [] }: Props = $props();
  const t = $derived(pick(uiMessages));
  const steps = $derived([t.stepTask, t.stepMark, t.stepCompare]);
</script>

<ol aria-label={t.steps}>
  {#each steps as step, i (i)}
    {const done = $derived(i < current)}
    <li aria-current={i === current ? 'step' : undefined}>
      <svelte:element this={done && hrefs[i] ? 'a' : 'span'} class="step" href={done ? hrefs[i] : undefined}>
        {#if done}
          <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M4 10.5l4 4L16 6" />
          </svg>
        {/if}
        {step}
        {#if done}<span class="sr-only">({t.stepDone})</span>{/if}
      </svelte:element>
    </li>
  {/each}
</ol>

<style>
  ol {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 4px;
    padding: 0;
    list-style: none;
  }

  .step {
    display: flex;
    align-items: center;
    gap: 7px;
    min-height: var(--control-height);
    padding: 8px 15px;
    border-radius: var(--radius-step);
    color: var(--muted);
    font-weight: 600;
    text-decoration: none;
  }

  a.step:hover {
    background: var(--soft);
  }

  [aria-current] .step {
    background: var(--ink);
    color: var(--sheet);
    forced-color-adjust: none;
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
