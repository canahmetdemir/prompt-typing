<script lang="ts">
  import type { WarmupResult } from '../../contracts/data.ts';
  import { personalBest } from '../../domain/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { Button, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  interface Props {
    warmups: readonly WarmupResult[];  // yeniden eskiye
    href: string;
  }

  const { warmups, href }: Props = $props();
  const t = $derived(pick(messages));
  const last = $derived(warmups[0]);
  // Rekor, son ısınmanın dili ve girdi türü içinde aranır.
  const best = $derived(last ? personalBest(warmups, last) : null);
  const wpm = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });
</script>

<Sheet class="narrow">
  <SectionTitle>{t.warmup}</SectionTitle>
  {#if last}
    <dl class="stats">
      <div><dt>{t.lastWpm}</dt><dd>{wpm(last.analysis.netWpm)}</dd></div>
      <div><dt>{t.bestWpm}</dt><dd>{best ? wpm(best.analysis.netWpm) : t.noBest}</dd></div>
      <div>
        <dt>{t.accuracy}</dt>
        <dd>{formatNumber(last.analysis.accuracy, { style: 'percent', maximumFractionDigits: 0 })}</dd>
      </div>
    </dl>
  {:else}
    <p>{t.noWarmup}</p>
  {/if}
  <div class="push-end"><Button variant="quiet" {href}>{t.startWarmup}</Button></div>
</Sheet>
