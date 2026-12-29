<script lang="ts">
  import { onMount } from 'svelte';
  import { isAiError, PROVIDERS } from '../../ai/index.ts';
  import type { AiErrorCode } from '../../contracts/ai.ts';
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { Attempt, AttemptVersion } from '../../contracts/data.ts';
  import { MAX_VERSIONS, RUN_MAX_TOKENS } from '../../contracts/limits.ts';
  import {
    AiCard, aiErrorMessage, ConnectDialog, connectedClient, connectionState, loadRelayStatus, providerName,
    RelayOffCard, relayOn, textPath,
  } from '../../connect/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Loading } from '../../ui/index.ts';
  import { headlines, messages } from './messages.ts';
  import { addedSentences, finding, versionIndex } from './run.ts';
  import RunColumn from './RunColumn.svelte';

  const { services, params }: ScreenProps = $props();
  const t = $derived(pick(messages));

  let status = $state<'loading' | 'missing' | 'failed' | 'ready'>('loading');
  let attempt = $state.raw<Attempt | null>(null);
  let index = $state(-1);
  let running = $state<number | null>(null);
  /** Sürüm sırasına göre tamamlanmamış cevap. */
  let partials = $state<Record<number, string>>({});
  let unsaved = $state<Record<number, boolean>>({});
  let failure = $state.raw<{ index: number; code: AiErrorCode; retryAfterMs: number | null } | null>(null);
  let online = $state(navigator.onLine);
  let dialog = $state(false);
  let keyChanges = $state(0);
  let controller: AbortController | null = null;

  const connection = $derived.by(() => {
    void keyChanges;
    return connectionState(services);
  });
  const providerId = $derived(connection.status === 'none' ? null : connection.provider);
  const provider = $derived(providerId ? providerName(providerId) : '');
  const path = $derived(providerId ? textPath(providerId) : 'direct');
  const free = $derived(path === 'own');
  // Kendi sunucusu internet olmadan da yanıt verebilir.
  const offline = $derived(!online && path !== 'own');
  const relay = $derived(path === 'relay' ? relayOn() : true);
  const canRun = $derived(!offline && connection.status === 'ready' && relay === true);
  $effect(() => {
    if (path === 'relay') void loadRelayStatus();
  });
  const usageUrl = $derived(PROVIDERS.find((p) => p.id === providerId)?.usageUrl);

  const shown = $derived(index > 0 ? [index - 1, index] : [index]);
  const versions = $derived(attempt && index >= 0 ? shown.map((i) => attempt!.versions[i]!) : []);
  const added = $derived(versions.length === 2 ? addedSentences(versions[0]!.text, versions[1]!.text) : []);
  const headline = $derived.by(() => {
    if (versions.length === 0) return '';
    const found = finding(versions);
    return found === 'changed'
      ? t.changed({ added: added.length, count: formatNumber(added.length) })
      : pick(headlines)[found];
  });
  const neitherRun = $derived(versions.length === 2 && versions.every((v) => !v.output));

  onMount(() => {
    void load();
    return () => {
      controller?.abort();
      controller = null;
      services.setBusy(false);
    };
  });

  async function load() {
    try {
      const found = await services.storage.store.getAttempt(params.id ?? '');
      if (!found) {
        status = 'missing';
        return;
      }
      attempt = found;
      index = versionIndex(params.v, found.versions.length);
      status = 'ready';
    } catch (error) {
      console.error(error);
      status = 'failed';
    }
  }

  async function run(targets: readonly number[]) {
    if (controller || !attempt) return;
    const own = (controller = new AbortController());
    let current = targets[0]!;
    failure = null;
    services.setBusy(true);
    try {
      const connected = await connectedClient(services);
      if (own.signal.aborted || !connected) return;
      for (const target of targets) {
        current = target;
        running = target;
        partials[target] = '';
        let text = '';
        let truncated = false;
        const request = { model: connected.model, system: null, prompt: attempt.versions[target]!.text, maxTokens: RUN_MAX_TOKENS };
        for await (const chunk of connected.client.stream(request, own.signal)) {
          if (own.signal.aborted) return;
          if (chunk.type === 'text') partials[target] = text += chunk.text;
          else truncated = chunk.truncated;
        }
        if (own.signal.aborted) return;
        if (!text) {
          failure = { index: target, code: 'bad-response', retryAfterMs: null };
          delete partials[target];
          return;
        }
        await save(target, {
          text, truncated, source: { provider: connected.client.provider, model: connected.model, at: Date.now() },
        });
        delete partials[target];
        if (own.signal.aborted) return;
      }
    } catch (error) {
      if (own.signal.aborted) return;
      if (!partials[current]) delete partials[current];
      failure = isAiError(error)
        ? { index: current, code: error.code, retryAfterMs: error.retryAfterMs }
        : { index: current, code: 'unknown', retryAfterMs: null };
    } finally {
      if (controller === own) {
        controller = null;
        running = null;
        services.setBusy(false);
      }
    }
  }

  function stop(event: MouseEvent) {
    // Çift tıklamanın ikincisi isteği durdurmasın.
    if (event.detail > 1) return;
    controller?.abort();
    controller = null;
    if (running !== null && !partials[running]) delete partials[running];
    running = null;
    services.setBusy(false);
  }

  // Başka bir değişiklik kaybolmasın diye deneme yeniden okunur.
  async function save(target: number, output: NonNullable<AttemptVersion['output']>) {
    const put = (from: Attempt): Attempt => ({
      ...from, versions: from.versions.map((v, i) => (i === target ? { ...v, output } : v)),
    });
    attempt = put(attempt!);
    unsaved[target] = false;
    try {
      const fresh = await services.storage.store.getAttempt(attempt.id);
      if (fresh?.versions[target]) await services.storage.store.saveAttempt(put(fresh));
    } catch (error) {
      console.error(error);
      unsaved[target] = true;
    }
  }

  function forgetKey() {
    if (!providerId) return;
    services.keys.forget(providerId);
    services.settings.update({ ai: null });
    failure = null;
    keyChanges++;
  }

  function columnTitle(position: number): string {
    if (versions.length === 1) return t.only;
    if (position === 0) return shown[0] === 0 ? t.first : t.previous;
    return index === attempt!.versions.length - 1 ? t.newer : t.next;
  }

  const copy = $derived({ label: t.copy, text: () => attempt!.versions[index]!.text });
</script>

<svelte:window bind:online />

{#snippet home()}
  <Button href="/">{t.home}</Button>
{/snippet}

{#if status === 'loading'}
  <Loading />
{:else if status === 'missing'}
  <AiCard level={1} title={t.missingTitle} body={t.missingBody} actions={home} />
{:else if status === 'failed' || !attempt}
  <AiCard level={1} title={t.failedTitle} body={t.failedBody} alarm actions={home} />
{:else if index < 0}
  {const href = $derived(`/task/${encodeURIComponent(attempt.taskId)}?attempt=${encodeURIComponent(attempt.id)}`)}
  <AiCard level={1} title={t.noVersionTitle} body={t.noVersionBody}>
    {#snippet actions()}
      <Button {href}>{t.continueTask}</Button>
    {/snippet}
  </AiCard>
{:else}
  <div class="stack grow">
    <Band kind="goal">
      <BigTitle size="lg">{headline}</BigTitle>
      <p class="lead">{t.lead} {canRun ? t.sends({ name: provider, path, server: services.settings.current.customServer ?? '' }) : ''}</p>
      {#if neitherRun && canRun}
        <div class="row">
          <Button variant="on-colour" disabled={running !== null} onclick={() => run(shown)}>{t.both}</Button>
          <span>{t.bothNote({ free })}</span>
        </div>
      {/if}
    </Band>

    {#if offline}
      {const message = $derived(aiErrorMessage('offline'))}
      <AiCard title={message.title} body={message.body} alarm {copy} />
    {:else if relay === false}
      <RelayOffCard {copy} onchoose={() => (dialog = true)} onforget={forgetKey} />
    {:else if connection.status === 'none'}
      <AiCard title={t.needKey} body={t.needKeyBody} {copy}>
        {#snippet actions()}
          <Button onclick={() => (dialog = true)}>{t.addKey}</Button>
        {/snippet}
      </AiCard>
    {:else if connection.status === 'needs-model'}
      <AiCard title={t.modelTitle} body={t.modelBody({ name: provider, free })} {copy}>
        {#snippet actions()}
          <Button href="/settings">{t.openSettings}</Button>
        {/snippet}
      </AiCard>
    {:else if failure}
      {const { code, index: at, retryAfterMs } = $derived(failure)}
      {const message = $derived(aiErrorMessage(code, providerId, retryAfterMs))}
      <div role="alert">
        <AiCard title={message.title} body={message.body} alarm {copy}>
          {#snippet actions()}
            {#if code === 'invalid-key' || code === 'no-access'}
              <Button onclick={() => (dialog = true)}>{t.replaceKey}</Button>
            {:else if code === 'model-not-found'}
              <Button href="/settings">{t.openSettings}</Button>
            {:else if code === 'quota' && usageUrl}
              <Button variant="quiet" target="_blank" rel="noopener noreferrer" href={usageUrl}>{t.openLimits}</Button>
            {:else}
              <Button variant="quiet" onclick={() => run([at])}>{t.retry}</Button>
            {/if}
          {/snippet}
        </AiCard>
      </div>
    {/if}

    <div class="columns">
      {#each shown as target, position (target)}
        <RunColumn
          title={columnTitle(position)} version={versions[position]!} lang={attempt.lang}
          added={position === 1 ? added : []} partial={partials[target] ?? null}
          running={running === target} runningName={provider} {free} unsaved={unsaved[target] ?? false}
          {canRun} busy={running !== null} onrun={() => run([target])} onstop={stop}
        />
      {/each}
    </div>

    <div class="row between foot">
      <Button
        variant="plain" disabled={attempt.versions.length >= MAX_VERSIONS} reason={t.reviseLimit}
        href="/task/{encodeURIComponent(attempt.taskId)}?attempt={encodeURIComponent(attempt.id)}"
      >{t.revise}</Button>
      <Button href="/">{t.task}</Button>
    </div>
  </div>
{/if}

<ConnectDialog
  {services} bind:open={dialog}
  onConnected={() => { keyChanges++; failure = null; }} onclose={() => keyChanges++}
/>

<style>
  .columns {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: var(--gap-page);
  }

  .foot {
    padding: 4px 8px;
  }
</style>
