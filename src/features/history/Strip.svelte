<script lang="ts">
  import type { KindHistory } from '../../domain/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { kindLabels, PartBox, SectionTitle, Sheet } from '../../ui/index.ts';
  import { cells } from './history.ts';
  import { messages } from './messages.ts';

  const { history }: { history: KindHistory } = $props();
  const t = $derived(pick(messages));
  const names = $derived(pick(kindLabels));
  const count = $derived(history.attempts.length);
  const rows = $derived(history.perKind.map((c) => ({ ...c, cells: cells(history, c.kind) })));
  const anyUnasked = $derived(rows.some((r) => r.asked < count));
</script>

<Sheet>
  <SectionTitle>{count === 1 ? t.stripTitleOne : t.stripTitle({ count: formatNumber(count) })}</SectionTitle>
  <ul>
    {#each rows as row (row.kind)}
      {const values = $derived({ asked: formatNumber(row.asked), said: formatNumber(row.said) })}
      <li>
        <strong>{names[row.kind]}</strong>
        <span
          class="cells" role="img" style:grid-template-columns="repeat({count}, minmax(0, 1fr))"
          aria-label={t.cellsLabel(values) + (row.asked < count ? t.unaskedLabel({ count: formatNumber(count - row.asked) }) : '')}
        >
          {#each row.cells as cell, i (i)}
            {#if cell === 'unasked'}
              <span class="unasked"></span>
            {:else}
              <PartBox kind={row.kind} filled={cell === 'said'} shape="bar" />
            {/if}
          {/each}
        </span>
        <span class="ratio">{t.ratio(values)}</span>
      </li>
    {/each}
  </ul>
  <p class="muted">{t.legend} {anyUnasked ? t.legendUnasked : ''}</p>
</Sheet>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    grid-template-columns: 190px minmax(0, 1fr) 70px;
    align-items: center;
    gap: 6px 20px;
  }

  .cells {
    display: grid;
    gap: 6px;
  }

  .unasked {
    align-self: center;
    justify-self: center;
    width: 50%;
    height: 4px;
    border-radius: 2px;
    background: var(--control-line);
    forced-color-adjust: none;
  }

  .ratio {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 700px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
