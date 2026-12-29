<script lang="ts">
  import { untrack } from 'svelte';
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { InputKind, Lang } from '../../contracts/base.ts';
  import type { Task } from '../../contracts/content.ts';
  import type { WarmupResult } from '../../contracts/data.ts';
  import type { EngineEvent } from '../../contracts/engine.ts';
  import { contextReasons, suggestTask } from '../../domain/index.ts';
  import { analyze } from '../../engine/index.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Loading } from '../../ui/index.ts';
  import { messages } from './messages.ts';
  import { findings, lastCompleted, type Findings } from './result.ts';
  import Result from './Result.svelte';
  import Typing from './Typing.svelte';

  const { services, params }: ScreenProps = $props();
  const t = $derived(pick(messages));

  interface Loaded { task: Task; lang: Lang; nextHref: string; skipHref: string }

  let data = $state.raw<Loaded | null>(null);
  let problem = $state<'missing' | 'load' | null>(null);
  let done = $state.raw<{ result: WarmupResult; found: Findings } | null>(null);
  let saveFailed = $state(false);

  const taskHref = (id: string) => `/task/${encodeURIComponent(id)}`;

  async function load(): Promise<void> {
    problem = null;
    try {
      const { tasks } = await services.catalog();
      const task = tasks.find((x) => x.id === params.taskId);
      if (!task) {
        problem = 'missing';
        return;
      }
      const lang = services.settings.current.textLang ?? uiLang();
      let next = tasks.find((x) => x.id === params.next);
      const skipHref = next ? taskHref(next.id) : '/';
      if (!next) {
        const attempts = await services.storage.store.listAttempts().catch((error: unknown) => {
          console.error(error);
          return [];
        });
        const others = tasks.filter((x) => x.id !== task.id);
        next = suggestTask(others, { topic: task.topic, lang }, attempts, Math.random) ?? undefined;
      }
      data = { task, lang, nextHref: next ? taskHref(next.id) : '/', skipHref };
    } catch (error) {
      console.error(error);
      problem = 'load';
    }
  }
  untrack(() => void load());

  async function finish(events: readonly EngineEvent[], inputKind: InputKind): Promise<void> {
    const { task, lang } = data!;
    const target = task.example[lang];
    const { store } = services.storage;
    // Okunamayan geçmiş sonucu gizlemez; yalnızca karşılaştırma yapılamaz.
    const history = await store.listWarmups().catch((error: unknown) => {
      console.error(error);
      return [] as WarmupResult[];
    });
    const analysis = analyze({ target, events, inputKind });
    const finishedAt = Date.now();
    const result: WarmupResult = {
      id: crypto.randomUUID(),
      finishedAt,
      taskId: task.id, taskRev: task.rev, textHash: task.exampleHash[lang],
      lang, inputKind, analysis,
      ineligible: [
        ...analysis.issues,
        ...contextReasons({ finishedAt, lastCompletedAt: lastCompleted(history, task.exampleHash[lang]) }),
      ],
    };
    saveFailed = false;
    try {
      await store.saveWarmup(result);
    } catch (error) {
      console.error(error);
      saveFailed = true;
    }
    done = { result, found: findings(result, target, history) };
    services.setBusy(false);
  }
</script>

{#if problem}
  <Band kind={problem === 'missing' ? 'context' : 'result'} layout="hero" fill>
    <BigTitle size="lg">{problem === 'missing' ? t.missingTitle : t.failedTitle}</BigTitle>
    <p class="lead">{problem === 'missing' ? t.missingBody : t.failedBody}</p>
    <div class="row">
      {#if problem === 'load'}
        <Button variant="on-colour" onclick={() => void load()}>{t.retry}</Button>
      {/if}
      <Button variant={problem === 'load' ? 'on-colour-quiet' : 'on-colour'} href="/">{t.home}</Button>
    </div>
  </Band>
{:else if !data}
  <Loading />
{:else if done}
  <Result
    result={done.result} found={done.found} lang={data.lang} nextHref={data.nextHref} {saveFailed}
    onagain={() => (done = null)}
  />
{:else}
  <Typing
    target={data.task.example[data.lang]} lang={data.lang} skipHref={data.skipHref}
    setBusy={services.setBusy} onfinish={(events, kind) => void finish(events, kind)}
  />
{/if}
