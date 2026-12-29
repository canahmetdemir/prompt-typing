<script lang="ts">
  import { untrack } from 'svelte';
  import type { ScreenProps } from '../../contracts/app.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Loading } from '../../ui/index.ts';
  import { loadTask, type Loaded } from './load.ts';
  import { messages } from './messages.ts';
  import Writer from './Writer.svelte';

  const { services, params }: ScreenProps = $props();
  const t = $derived(pick(messages));
  const textLang = () => services.settings.current.textLang ?? uiLang();

  let loaded = $state.raw<Loaded | null>(null);
  let round = $state(0);

  $effect(() => {
    void round;
    let alive = true;
    untrack(() => {
      loaded = null;
      void loadTask(services, params.taskId ?? '', params.attempt, textLang()).then((result) => {
        if (alive) loaded = result;
      });
    });
    return () => (alive = false);
  });
</script>

{#if loaded === null}
  <Loading />
{:else if loaded.kind === 'write'}
  <Writer
    {services} task={loaded.task} attempt={loaded.attempt} readFailed={loaded.readFailed}
    lang={loaded.lang}
  />
{:else if loaded.kind === 'error'}
  <Band kind="result" layout="hero" fill>
    <BigTitle size="lg">{t.errorTitle}</BigTitle>
    <p class="lead">{t.errorBody}</p>
    <div class="row">
      <Button variant="on-colour" onclick={() => round++}>{t.retry}</Button>
      <Button variant="on-colour-quiet" href="/">{t.home}</Button>
    </div>
  </Band>
{:else}
  <Band kind="context" layout="hero" fill>
    <BigTitle size="lg">{loaded.kind === 'gone-task' ? t.goneTask : t.goneAttempt}</BigTitle>
    <p class="lead">{loaded.kind === 'gone-task' ? t.goneTaskBody : t.goneAttemptBody}</p>
    <div class="row">
      {#if loaded.kind === 'gone-attempt'}
        <Button variant="on-colour" href="/task/{encodeURIComponent(loaded.taskId)}">{t.startNew}</Button>
      {:else if loaded.attemptId}
        <Button variant="on-colour" href="/attempt/{encodeURIComponent(loaded.attemptId)}">{t.seeText}</Button>
      {/if}
      <Button variant="on-colour-quiet" href="/">{t.home}</Button>
    </div>
  </Band>
{/if}
