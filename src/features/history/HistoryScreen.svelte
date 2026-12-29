<script lang="ts">
  import { onMount } from 'svelte';
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { PointKind, Task } from '../../contracts/content.ts';
  import type { Attempt, WarmupResult } from '../../contracts/data.ts';
  import { HISTORY_MIN_ATTEMPTS } from '../../contracts/limits.ts';
  import { kindHistory, suggestTask, warmupFor } from '../../domain/index.ts';
  import { formatNumber, pick, uiLang } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Loading } from '../../ui/index.ts';
  import AttemptTable from './AttemptTable.svelte';
  import { finding } from './history.ts';
  import { dominant, messages, some } from './messages.ts';
  import Strip from './Strip.svelte';
  import WarmupSummary from './WarmupSummary.svelte';

  const { services }: ScreenProps = $props();
  const t = $derived(pick(messages));

  let status = $state<'loading' | 'failed' | 'ready'>('loading');
  let attempts = $state.raw<readonly Attempt[]>([]);
  let warmups = $state.raw<readonly WarmupResult[]>([]);
  let tasks = $state.raw<readonly Task[]>([]);

  onMount(async () => {
    try {
      const { store } = services.storage;
      const [a, w, catalog] = await Promise.all([store.listAttempts(), store.listWarmups(), services.catalog()]);
      [attempts, warmups, tasks] = [a, w, catalog.tasks];
      status = 'ready';
    } catch (error) {
      console.error(error);
      status = 'failed';
    }
  });

  const history = $derived(kindHistory(attempts, tasks));
  const found = $derived(finding(history));
  const textLang = $derived(services.settings.current.textLang ?? uiLang());

  const suggest = (from: readonly Task[]) =>
    suggestTask(from, { topic: 'any', lang: textLang }, attempts, Math.random);

  const practise = $derived.by(() => {
    if (found.type !== 'dominant' && found.type !== 'some') return null;
    const kind: PointKind = found.kind;
    return suggest(tasks.filter((task) => task.points.some((p) => p.kind === kind)));
  });

  const warmupHref = $derived.by(() => {
    const next = suggest(tasks);
    const warm = next && warmupFor(next, tasks, warmups, Math.random);
    return warm ? `/warmup/${encodeURIComponent(warm.id)}?next=${encodeURIComponent(next.id)}` : '/';
  });

  async function remove(id: string) {
    await services.storage.store.deleteAttempt(id);
    attempts = attempts.filter((a) => a.id !== id);
  }
</script>

{#if status === 'loading'}
  <Loading />
{:else if status === 'failed'}
  <Band kind="result" layout="hero" fill>
    <BigTitle size="lg">{t.failedTitle}</BigTitle>
    <p class="lead">{t.failedBody}</p>
    <Button variant="on-colour" onclick={() => location.reload()}>{t.reload}</Button>
  </Band>
{:else}
  <div class="stack grow">
    {#if attempts.length === 0}
      <Band kind="context" art="learn" artSize="lg" layout="hero" fill>
        <BigTitle>{t.emptyTitle}</BigTitle>
        <p class="lead">{t.emptyBody}</p>
        <div class="row">
          <Button variant="on-colour" href="/">{t.pickTask}</Button>
          <Button variant="on-colour-quiet" href="/settings">{t.import}</Button>
        </div>
      </Band>
      {#if warmups.length > 0}
        <WarmupSummary {warmups} href={warmupHref} />
      {/if}
    {:else}
      <Band kind="context">
        {#if found.type === 'few'}
          <BigTitle size="lg">{t.fewTitle}</BigTitle>
          <p class="lead">{t.fewBody({ need: formatNumber(HISTORY_MIN_ATTEMPTS), have: formatNumber(found.have) })}</p>
        {:else if found.type === 'all'}
          <BigTitle size="lg">{t.allTitle}</BigTitle>
          <p class="lead">{t.allBody}</p>
        {:else}
          <BigTitle size="lg">{pick(found.type === 'dominant' ? dominant : some)[found.kind]}</BigTitle>
          <p class="lead">{t.missedBody({ asked: formatNumber(found.asked), missed: formatNumber(found.missed) })}</p>
        {/if}
        <Button variant="on-colour" href={practise ? `/task/${encodeURIComponent(practise.id)}` : '/'}>
          {practise ? t.practise : t.pickTask}
        </Button>
      </Band>
      {#if history.attempts.length > 0}
        <Strip {history} />
      {/if}
      <div class="split">
        <AttemptTable {attempts} {tasks} ondelete={remove} />
        <WarmupSummary {warmups} href={warmupHref} />
      </div>
    {/if}
  </div>
{/if}
