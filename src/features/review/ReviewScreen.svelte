<script lang="ts">
  import { onMount } from 'svelte';
  import { buildCopyText, buildReviewRequest, isAiError, parseReview, PROVIDERS } from '../../ai/index.ts';
  import type { AiErrorCode, ReviewInput } from '../../contracts/ai.ts';
  import type { ScreenProps } from '../../contracts/app.ts';
  import type { Task } from '../../contracts/content.ts';
  import type { Attempt, AttemptVersion } from '../../contracts/data.ts';
  import {
    AiCard, aiErrorMessage, ConnectDialog, connectedClient, connectionState, loadRelayStatus, providerName,
    RelayOffCard, relayOn, textPath,
  } from '../../connect/index.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import { Button, kindLabels, Loading } from '../../ui/index.ts';
  import { messages } from './messages.ts';
  import { partialUnderstood, versionIndex } from './review.ts';
  import ReviewResult from './ReviewResult.svelte';

  type Loaded =
    | { status: 'loading' }
    | { status: 'missing' }
    | { status: 'failed' }
    | { status: 'no-version'; attempt: Attempt }
    | { status: 'ready'; attempt: Attempt; index: number; task: Task };
  type Phase =
    | { kind: 'idle' }
    | { kind: 'asking' }
    | { kind: 'failed'; code: AiErrorCode; retryAfterMs: number | null }
    | { kind: 'unreadable'; truncated: boolean };

  const { services, params }: ScreenProps = $props();
  const t = $derived(pick(messages));

  let data = $state.raw<Loaded>({ status: 'loading' });
  let phase = $state.raw<Phase>({ kind: 'idle' });
  let review = $state.raw<AttemptVersion['review']>(null);
  let saved = $state(true);
  let asking = $state(false); // kayıtlı yorum varken yeniden sorma görünümü
  let raw = $state('');
  let showRaw = $state(false);
  let online = $state(navigator.onLine);
  let dialog = $state(false);
  // Kasa tepkisel değildir; bağlama penceresi kapanınca yeniden okunur.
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
  const usageUrl = $derived(PROVIDERS.find((p) => p.id === providerId)?.usageUrl);
  const relay = $derived(path === 'relay' ? relayOn() : true);
  $effect(() => {
    if (path === 'relay') void loadRelayStatus();
  });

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
      const [attempt, catalog] = await Promise.all([
        services.storage.store.getAttempt(params.id ?? ''), services.catalog(),
      ]);
      const task = catalog.tasks.find((item) => item.id === attempt?.taskId);
      if (!attempt || !task) {
        data = { status: 'missing' };
        return;
      }
      const index = versionIndex(params.v, attempt.versions.length);
      if (index < 0) {
        data = { status: 'no-version', attempt };
        return;
      }
      review = attempt.versions[index]!.review;
      data = { status: 'ready', attempt, index, task };
    } catch (error) {
      console.error(error);
      data = { status: 'failed' };
    }
  }

  function input(): ReviewInput | null {
    if (data.status !== 'ready') return null;
    const { attempt, index, task } = data;
    const lang = uiLang();
    const names = pick(kindLabels);
    return {
      uiLang: lang,
      situation: task.situation[lang],
      points: task.points.map(({ kind, hint }) => ({ kind, label: names[kind], hint: hint[lang] })),
      prompt: attempt.versions[index]!.text,
    };
  }

  const copy = $derived({ label: t.copy, text: () => buildCopyText(input()!) });

  async function ask() {
    const request = input();
    if (controller || !request) return;
    const own = (controller = new AbortController());
    phase = { kind: 'asking' };
    raw = '';
    showRaw = false;
    services.setBusy(true);
    try {
      const connected = await connectedClient(services);
      if (own.signal.aborted) return;
      if (!connected) {
        phase = { kind: 'idle' };
        return;
      }
      let truncated = false;
      for await (const chunk of connected.client.stream(buildReviewRequest(request, connected.model), own.signal)) {
        if (own.signal.aborted) return;
        if (chunk.type === 'text') raw += chunk.text;
        else truncated = chunk.truncated;
      }
      if (own.signal.aborted) return;
      const parsed = truncated ? null : parseReview(raw);
      if (!parsed) {
        phase = { kind: 'unreadable', truncated };
        return;
      }
      review = { ...parsed, source: { provider: connected.client.provider, model: connected.model, at: Date.now() } };
      asking = false;
      phase = { kind: 'idle' };
      await save(review);
    } catch (error) {
      if (own.signal.aborted) return;
      phase = isAiError(error)
        ? { kind: 'failed', code: error.code, retryAfterMs: error.retryAfterMs }
        : { kind: 'failed', code: 'unknown', retryAfterMs: null };
    } finally {
      if (controller === own) {
        controller = null;
        services.setBusy(false);
      }
    }
  }

  function stop(event: MouseEvent) {
    // Çift tıklamanın ikincisi isteği durdurmasın.
    if (event.detail > 1) return;
    controller?.abort();
    controller = null;
    services.setBusy(false);
    phase = { kind: 'failed', code: 'cancelled', retryAfterMs: null };
  }

  // Başka bir değişiklik kaybolmasın diye deneme yeniden okunur.
  async function save(next: NonNullable<AttemptVersion['review']>) {
    if (data.status !== 'ready') return;
    const { attempt, index } = data;
    saved = true;
    try {
      const fresh = await services.storage.store.getAttempt(attempt.id);
      if (!fresh?.versions[index]) return;
      const versions = fresh.versions.map((v, i) => (i === index ? { ...v, review: next } : v));
      await services.storage.store.saveAttempt({ ...fresh, versions });
    } catch (error) {
      console.error(error);
      saved = false;
    }
  }

  function addKey() {
    dialog = true;
  }

  function forgetKey() {
    if (!providerId) return;
    services.keys.forget(providerId);
    services.settings.update({ ai: null });
    keyChanges++;
  }

  function connected() {
    keyChanges++;
    phase = { kind: 'idle' };
  }

  const stopFocus = (node: HTMLElement) => {
    node.querySelector('button')?.focus();
  };
</script>

<svelte:window bind:online />

{#snippet previous()}
  {#if review}
    <Button variant="bare" onclick={() => { asking = false; phase = { kind: 'idle' }; }}>{t.showPrevious}</Button>
  {/if}
{/snippet}

{#snippet home()}
  <Button href="/">{t.home}</Button>
{/snippet}

{#snippet rawAnswer()}
  {#if showRaw}
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <pre role="region" aria-label={t.raw} tabindex="0">{raw}</pre>
  {/if}
{/snippet}

{#snippet rawToggle()}
  {#if raw}
    <Button variant="quiet" onclick={() => (showRaw = !showRaw)}>{showRaw ? t.hideRaw : t.showRaw}</Button>
  {/if}
{/snippet}

{#if data.status === 'loading'}
  <Loading />
{:else if data.status === 'missing'}
  <AiCard level={1} title={t.missingTitle} body={t.missingBody} actions={home} />
{:else if data.status === 'failed'}
  <AiCard level={1} title={t.failedTitle} body={t.failedBody} alarm actions={home} />
{:else if data.status === 'no-version'}
  {const href = $derived(`/task/${encodeURIComponent(data.attempt.taskId)}?attempt=${encodeURIComponent(data.attempt.id)}`)}
  <AiCard level={1} title={t.noVersionTitle} body={t.noVersionBody}>
    {#snippet actions()}
      <Button {href}>{t.continueTask}</Button>
    {/snippet}
  </AiCard>
{:else if phase.kind === 'asking'}
  {const partial = $derived(partialUnderstood(raw))}
  <AiCard level={1} title={t.reading({ name: provider })}>
    {#if partial}<p class="partial">{partial}</p>{/if}
    <Loading label={t.waiting} />
    <div {@attach stopFocus}><Button variant="quiet" onclick={stop}>{t.stop}</Button></div>
  </AiCard>
{:else if phase.kind === 'unreadable'}
  <AiCard
    level={1} alarm {copy}
    title={phase.truncated ? t.cutTitle : aiErrorMessage('bad-response', providerId).title}
    body={phase.truncated ? t.cutBody({ free }) : t.unreadableBody({ free })}
  >
    {@render rawAnswer()}
    {#snippet actions()}
      {@render rawToggle()}
      <Button variant="quiet" onclick={ask}>{t.askAgain}</Button>
      {@render previous()}
    {/snippet}
  </AiCard>
{:else if phase.kind === 'failed' && !offline && relay === true}
  {const code = $derived(phase.code)}
  {const message = $derived(aiErrorMessage(code, providerId, phase.retryAfterMs))}
  <AiCard level={1} title={message.title} body={message.body} alarm={code !== 'cancelled'} {copy}>
    {@render rawAnswer()}
    {#snippet actions()}
      {#if code === 'invalid-key' || code === 'no-access'}
        <Button onclick={addKey}>{t.replaceKey}</Button>
      {:else if code === 'model-not-found'}
        <Button href="/settings">{t.openSettings}</Button>
      {:else if code === 'quota' && usageUrl}
        <Button variant="quiet" target="_blank" rel="noopener noreferrer" href={usageUrl}>{t.openLimits}</Button>
      {:else}
        <Button variant="quiet" onclick={ask}>{code === 'cancelled' || code === 'refused' ? t.askAgain : t.retry}</Button>
      {/if}
      {@render rawToggle()}
      {@render previous()}
    {/snippet}
  </AiCard>
{:else if review && !asking}
  <ReviewResult
    attempt={data.attempt} index={data.index} {review} {saved}
    onask={() => (asking = true)}
  />
{:else if offline}
  {const message = $derived(aiErrorMessage('offline'))}
  <AiCard level={1} title={message.title} body={message.body} alarm {copy} actions={previous} />
{:else if relay === null}
  <Loading />
{:else if relay === false}
  <RelayOffCard level={1} {copy} onchoose={addKey} onforget={forgetKey} />
  {#if review}<div>{@render previous()}</div>{/if}
{:else if connection.status === 'none'}
  <AiCard level={1} title={t.askTitle} body={t.askBody} {copy}>
    {#snippet actions()}
      <Button onclick={addKey}>{t.addKey}</Button>
      {@render previous()}
    {/snippet}
  </AiCard>
{:else if connection.status === 'needs-model'}
  <AiCard level={1} title={t.modelTitle} body={t.modelBody({ name: provider, free })} {copy}>
    {#snippet actions()}
      <Button href="/settings">{t.openSettings}</Button>
      {@render previous()}
    {/snippet}
  </AiCard>
{:else}
  <AiCard level={1} title={t.askTitle} body={t.askConnected({ name: provider, path, server: services.settings.current.customServer ?? '' })} {copy}>
    {#if review}<p>{t.askAgainNote({ free })}</p>{/if}
    {#snippet actions()}
      <Button onclick={ask}>{t.ask({ name: provider })}</Button>
      {@render previous()}
    {/snippet}
  </AiCard>
{/if}

<ConnectDialog {services} bind:open={dialog} onConnected={connected} onclose={() => keyChanges++} />

<style>
  .partial {
    max-width: 60ch;
    font-size: 18px;
    overflow-wrap: break-word;
  }

  pre {
    max-height: 320px;
    margin: 0;
    padding: 16px 20px;
    overflow: auto;
    border-radius: var(--radius-chip);
    background: var(--soft);
    font: inherit;
    font-size: 16px;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
