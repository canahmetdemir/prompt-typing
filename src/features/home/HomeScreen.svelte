<script lang="ts">
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { Lang } from '../../contracts/base.ts';
  import type { Task } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { suggestTask, warmupFor } from '../../domain/index.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import {
    Band, BigTitle, Button, FilterGroup, Loading, MarkedText, Notice, SectionTitle, Sheet, TopicCard, topicLabels,
  } from '../../ui/index.ts';
  import { cardTasks, doneTaskIds, latestDraft, TOPICS, withoutPart } from './home.ts';
  import { messages } from './messages.ts';
  import { visitSeed } from './visit.ts';

  const { services }: ScreenProps = $props();

  interface Loaded {
    tasks: readonly Task[];
    attempts: readonly Attempt[];
    hero: Task;
    warm: Task | null;
    example: Task;
    first: boolean;
    historyFailed: boolean;
  }

  const t = $derived(pick(messages));
  const settings = $derived(services.settings.current);
  const lang: Lang = $derived(settings.textLang ?? uiLang());
  const foreign = $derived(lang === uiLang() ? undefined : lang);
  const rng = () => visitSeed;

  let data = $state.raw<Loaded | null>(null);
  let failed = $state(false);

  async function load(): Promise<void> {
    failed = false;
    try {
      let historyFailed = false;
      const history = <T,>(read: Promise<T[]>) => read.catch((error: unknown) => {
        console.error(error);
        historyFailed = true;
        return [] as T[];
      });
      const [{ tasks }, attempts, warmups] = await Promise.all([
        services.catalog(),
        history(services.storage.store.listAttempts()),
        history(services.storage.store.listWarmups()),
      ]);
      const { topic, textLang } = services.settings.current;
      const filter = { topic, lang: textLang ?? uiLang() };
      // Öneri yükleme anında bir kez seçilir; süzgeç veya dil değişince başlık değişmez.
      const hero = suggestTask(tasks, filter, attempts, rng) ?? tasks[0];
      if (!hero) throw new Error('the catalogue is empty');
      const warm = warmupFor(hero, tasks, warmups, rng);
      const example = warm ?? tasks.find((task) => task.id !== hero.id) ?? hero;
      const first = !historyFailed && attempts.length === 0 && warmups.length === 0;
      data = { tasks, attempts, hero, warm, example, first, historyFailed };
    } catch (error) {
      console.error(error);
      failed = true;
    }
  }
  void load();

  const taskHref = (id: string) => `/task/${encodeURIComponent(id)}`;

  const draft = $derived.by(() => {
    const attempt = data && latestDraft(data.attempts);
    const task = attempt && data?.tasks.find((x) => x.id === attempt.taskId);
    if (!attempt || !task) return null;
    return {
      title: task.title[attempt.lang],
      lang: attempt.lang,
      href: `${taskHref(task.id)}?attempt=${encodeURIComponent(attempt.id)}`,
    };
  });

  const cards = $derived(
    data ? cardTasks(data.tasks, { topic: settings.topic, hero: data.hero, lang }, data.attempts, rng) : [],
  );
  const done = $derived(doneTaskIds(data?.attempts ?? []));
  const options = $derived([
    { value: 'any' as const, label: t.all },
    ...TOPICS.map((topic) => ({ value: topic, label: pick(topicLabels)[topic] })),
  ]);

  const holed = $derived.by(() => {
    if (!data?.first) return null;
    const { example } = data;
    const cut = withoutPart(example.example[lang], example.exampleMarks[lang]);
    const hint = cut && example.points.find((p) => p.kind === cut.kind)?.hint[lang];
    return cut && hint ? { ...cut, hint } : null;
  });
</script>

{#if failed}
  <Band kind="result" layout="hero" fill>
    <BigTitle size="lg">{t.failedTitle}</BigTitle>
    <p class="lead">{t.failedBody}</p>
    <Button variant="on-colour" onclick={() => void load()}>{t.retry}</Button>
  </Band>
{:else if !data}
  <Loading />
{:else}
  {#if data.historyFailed}
    <Notice tone="alarm" role="alert">{t.historyFailed}</Notice>
  {/if}

  <Band topic={data.hero.topic} art={data.hero.topic} artSize="lg" layout="hero">
    {#if data.first}
      <BigTitle size="hero">{t.firstTitle}</BigTitle>
      <p class="intro">{t.firstLead}</p>
      <div class="row">
        <Button variant="on-colour" href={taskHref(data.hero.id)}>{t.firstWrite}</Button>
      </div>
    {:else}
      <BigTitle size="hero"><span lang={foreign}>{data.hero.title[lang]}</span></BigTitle>
      <p class="intro" lang={foreign}>{data.hero.situation[lang]}</p>
      <div class="row">
        <Button variant="on-colour" href={taskHref(data.hero.id)}>{t.write}</Button>
        {#if data.warm}
          <Button
            variant={settings.skipWarmup ? 'plain' : 'on-colour-quiet'}
            href={`/warmup/${encodeURIComponent(data.warm.id)}?next=${encodeURIComponent(data.hero.id)}`}
          >{t.warm}</Button>
        {/if}
      </div>
    {/if}
  </Band>

  {#if holed}
    <Sheet label={t.exampleLabel}>
      <MarkedText text={holed.text} marks={holed.marks} gaps={[{ at: holed.at, label: holed.hint }]} lang={foreign} />
      <p class="muted">{t.legend}</p>
    </Sheet>
  {/if}

  {#if draft}
    <a class="draft" href={draft.href}>
      <span><strong>{t.draft}</strong> <span lang={draft.lang === uiLang() ? undefined : draft.lang}>{draft.title}</span></span>
      <span class="resume">{t.resume}</span>
    </a>
  {/if}

  <div class="row between pick">
    <SectionTitle size="xl">{t.pick}</SectionTitle>
    <FilterGroup
      label={t.topic} value={settings.topic} {options}
      onchange={(topic) => services.settings.update({ topic })}
    />
  </div>
  {#if cards.length}
    <div class="cards">
      {#each cards as task (task.id)}
        <TopicCard
          topic={task.topic} title={task.title[lang]} summary={task.summary[lang]} href={taskHref(task.id)}
          lang={foreign} note={done.has(task.id) ? t.done : undefined}
        />
      {/each}
    </div>
  {:else}
    <p class="muted">{t.noOther}</p>
  {/if}
{/if}

<style>
  .intro {
    max-width: 46ch;
    font-size: 20px;
  }

  .draft {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 6px 20px;
    min-height: var(--control-height);
    padding: 18px 26px;
    border-radius: var(--radius-tile);
    background: var(--sheet);
    text-decoration: none;
    overflow-wrap: anywhere;
  }

  .resume {
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .pick {
    padding: 14px 6px 4px;
  }

  .cards {
    display: flex;
    flex-wrap: wrap;
    gap: var(--gap-page);
  }
</style>
