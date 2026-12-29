<script lang="ts">
  import type { Lang } from '../../contracts/base.ts';
  import type { WarmupResult } from '../../contracts/data.ts';
  import { formatNumber, pick, uiLang } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Notice, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages, reasons } from './messages.ts';
  import type { Findings } from './result.ts';

  interface Props {
    result: WarmupResult;
    found: Findings;
    lang: Lang;
    nextHref: string;
    saveFailed: boolean;
    onagain: () => void;
  }
  const { result, found, lang, nextHref, saveFailed, onagain }: Props = $props();

  const t = $derived(pick(messages));
  const foreign = $derived(lang === uiLang() ? undefined : lang);
  const whole = (value: number) => formatNumber(value, { maximumFractionDigits: 0 });
  const percent = (value: number) => formatNumber(value, { style: 'percent', maximumFractionDigits: 0 });
  const seconds = (ms: number) =>
    t.seconds({ value: formatNumber(ms / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) });

  const slowest = $derived(found.slow[0]);
  const title = $derived(
    slowest ? t.waitedOn({ word: slowest.text })
    : found.record === 'new' ? t.newBest({ wpm: whole(result.analysis.netWpm) })
    : t.finished,
  );
  const delta = $derived.by(() => {
    if (found.delta === null) return null;
    const rounded = Math.round(Math.abs(found.delta) * 100);
    if (rounded === 0) return t.same;
    return (found.delta > 0 ? t.faster : t.slower)({ percent: percent(rounded / 100) });
  });

  function focusTitle(node: HTMLElement): void {
    const heading = node.querySelector('h1');
    if (!heading) return;
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
</script>

<div class="stack grow" {@attach focusTitle}>
  <Band kind="form">
    <BigTitle size="lg">{title}</BigTitle>
    <Button variant="on-colour" href={nextHref}>{t.toTask}</Button>
  </Band>

  {#if saveFailed}
    <Notice tone="alarm" role="alert">{t.notSaved}</Notice>
  {/if}

  <div class="split">
    <Sheet class="wide">
      <SectionTitle>{t.words}</SectionTitle>
      {#if found.slow.length}
        <ul>
          {#each found.slow as word, i (i)}
            <li>
              <span class="word" lang={foreign}>{word.text}</span>
              <span class="measure">
                <span class="bar" data-kind="form" style:width={`${word.share * 80}%`} aria-hidden="true"></span>
                <span class="time">{seconds(word.waitMs)}</span>
              </span>
            </li>
          {/each}
        </ul>
      {:else}
        <p>{t.noSlow}</p>
      {/if}
    </Sheet>

    <Sheet class="narrow">
      <SectionTitle>{t.thisRun}</SectionTitle>
      <dl class="stats">
        <div><dt>{t.netWpm}</dt><dd>{whole(result.analysis.netWpm)}</dd></div>
        <div><dt>{t.accuracy}</dt><dd>{percent(result.analysis.accuracy)}</dd></div>
        {#if result.analysis.rhythm !== null}
          <div><dt>{t.rhythm}</dt><dd>{whole(result.analysis.rhythm)}</dd></div>
        {/if}
      </dl>
      {#if found.record}
        <p><strong>{found.record === 'new' ? t.newRecord : t.firstRecord}</strong></p>
      {/if}
      {#if delta}<p>{delta}</p>{/if}
      {#if found.reason}<p>{pick(reasons)[found.reason]}</p>{/if}
      <div class="push-end">
        <Button variant="quiet" size="sm" onclick={onagain}>{t.again}</Button>
      </div>
    </Sheet>
  </div>
</div>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 0;
    list-style: none;
    font-size: 24px;
    font-weight: 500;
  }

  li {
    display: grid;
    grid-template-columns: minmax(0, 260px) minmax(0, 1fr);
    align-items: center;
    gap: 4px 20px;
  }

  .word {
    overflow-wrap: anywhere;
  }

  .measure {
    display: flex;
    align-items: center;
    gap: 14px;
  }

  .bar {
    height: 34px;
    border-radius: 11px;
    background: var(--tone);
  }

  .time {
    font-size: 18px;
    white-space: nowrap;
  }

  .stats dd {
    font-size: 26px;
  }

  @media (max-width: 700px) {
    li {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
