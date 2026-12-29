<script lang="ts">
  import { untrack } from 'svelte';
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { Task } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { pick } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Loading } from '../../ui/index.ts';
  import Board from './Board.svelte';
  import { messages } from './messages.ts';
  import { versionNumber } from './version.ts';

  const { services, params }: ScreenProps = $props();
  const t = $derived(pick(messages));

  type Loaded =
    | { kind: 'ready'; attempt: Attempt; task: Task | undefined; number: number }
    | { kind: 'draft'; attempt: Attempt }
    | { kind: 'missing' }
    | { kind: 'error' };

  let loaded = $state.raw<Loaded | null>(null);

  async function load(): Promise<Loaded> {
    try {
      const attempt = await services.storage.store.getAttempt(params.id ?? '');
      if (!attempt) return { kind: 'missing' };
      const number = versionNumber(params.v, attempt.versions.length);
      if (number === 0) return { kind: 'draft', attempt };
      // Katalog okunamasa da kullanıcının metni işaretlenebilir.
      const catalog = await services.catalog().catch((error: unknown) => console.error(error));
      return { kind: 'ready', attempt, number, task: catalog?.tasks.find((x) => x.id === attempt.taskId) };
    } catch (error) {
      console.error(error);
      return { kind: 'error' };
    }
  }

  $effect(() => {
    let alive = true;
    untrack(() => void load().then((result) => {
      if (alive) loaded = result;
    }));
    return () => (alive = false);
  });
</script>

{#if loaded === null}
  <Loading />
{:else if loaded.kind === 'ready'}
  <Board {services} attempt={loaded.attempt} task={loaded.task} number={loaded.number} />
{:else}
  <Band kind={loaded.kind === 'error' ? 'result' : 'context'} layout="hero" fill>
    <BigTitle size="lg">
      {loaded.kind === 'missing' ? t.missingTitle : loaded.kind === 'draft' ? t.draftTitle : t.errorTitle}
    </BigTitle>
    <p class="lead">
      {loaded.kind === 'missing' ? t.missingBody : loaded.kind === 'draft' ? t.draftBody : t.errorBody}
    </p>
    <div class="row">
      {#if loaded.kind === 'draft'}
        <Button variant="on-colour" href="/task/{encodeURIComponent(loaded.attempt.taskId)}?attempt={loaded.attempt.id}">
          {t.keepWriting}
        </Button>
      {/if}
      <Button variant="on-colour-quiet" href="/">{t.home}</Button>
    </div>
  </Band>
{/if}
