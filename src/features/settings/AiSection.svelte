<script lang="ts">
  import { onMount } from 'svelte';
  import { isAiError } from '../../ai/index.ts';
  import type { AiErrorCode, AiModel } from '../../contracts/ai.ts';
  import type { AppServices } from '../../contracts/app.ts';
  import {
    aiErrorMessage, ConnectDialog, connectionState, listErrorCode, loadRelayStatus, ModelPicker, providerInfo,
    providerName, relayOn, storedClient, storedKey, textPath,
  } from '../../connect/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { Button, Dialog, Loading, Notice, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  interface Props {
    services: AppServices;
    /** Kasa tepkisel değildir; "tüm veriyi sil" sonrası yeniden okunsun diye artar. */
    revision: number;
  }

  const { services, revision }: Props = $props();
  const t = $derived(pick(messages));

  let changes = $state(0);
  let dialog = $state(false);
  let confirming = $state(false);
  let models = $state.raw<readonly AiModel[] | null>(null);
  let failure = $state.raw<{ code: AiErrorCode; retryAfterMs: number | null } | null>(null);
  let loading = $state(false);
  let note = $state<'works' | 'saved' | 'forgotten' | 'removed' | null>(null);
  let request: AbortController | null = null;
  let root = $state<HTMLElement>();

  const connection = $derived.by(() => {
    void revision;
    void changes;
    return connectionState(services);
  });
  const stored = $derived.by(() => {
    void revision;
    void changes;
    return connection.status === 'none' ? null : storedKey(services, connection.provider);
  });
  const provider = $derived(connection.status === 'none' ? null : connection.provider);
  const name = $derived(provider ? providerName(provider) : '');
  const own = $derived(provider !== null && textPath(provider) === 'own');
  const info = $derived(provider ? providerInfo(provider) : null);
  const relay = $derived(info?.relayed ? relayOn() : true);
  $effect(() => {
    if (info?.relayed) void loadRelayStatus();
  });
  const current = $derived(connection.status === 'ready' ? connection.model : '');
  const inList = $derived(models?.some((m) => m.id === current) ?? false);
  // Listede olmayan seçim, sessizce başka bir modele dönmüş gibi görünmesin.
  const choices = $derived(models ?? (current ? [{ id: current, label: current }] : []));
  let selected = $derived(!models || inList ? current : '');

  onMount(() => () => request?.abort());

  function reset() {
    request?.abort();
    request = null;
    loading = false;
    models = null;
    failure = null;
    note = null;
    changes++;
  }

  async function listModels(announce: boolean) {
    if (request || !provider || relay !== true) return;
    const own = (request = new AbortController());
    loading = true;
    failure = null;
    note = null;
    try {
      const client = await storedClient(services, provider);
      const list = await client.listModels(own.signal);
      if (own.signal.aborted) return;
      models = list;
      if (announce) note = 'works';
    } catch (error) {
      if (own.signal.aborted) return;
      failure = isAiError(error)
        ? { code: listErrorCode(provider, error.code), retryAfterMs: error.retryAfterMs }
        : { code: 'unknown', retryAfterMs: null };
    } finally {
      if (request === own) {
        request = null;
        loading = false;
      }
    }
  }

  function chooseModel(model: string) {
    if (connection.status === 'none' || !model) return;
    services.settings.update({ ai: { provider: connection.provider, model } });
    note = 'saved';
  }

  function forget() {
    if (connection.status === 'none') return;
    const removed = own;
    services.keys.forget(connection.provider);
    services.settings.update({ ai: null, ...(removed ? { customServer: null } : {}) });
    reset();
    note = removed ? 'removed' : 'forgotten';
    confirming = false;
    requestAnimationFrame(() => {
      const heading = root?.querySelector('h2');
      if (!heading) return;
      heading.tabIndex = -1;
      heading.focus();
    });
  }
</script>

<Sheet class="wide">
  <div class="inner" bind:this={root}>
    <SectionTitle>{t.ai}</SectionTitle>
    <p class="muted body">{t.aiBody}</p>

    {#if connection.status === 'none'}
      <div><Button onclick={() => (dialog = true)}>{t.addKey}</Button></div>
    {:else}
      <div class="state toned" data-kind={connection.status === 'ready' && relay !== false ? 'goal' : 'form'}>
        <span class="row">
          {#if connection.status === 'ready' && relay !== false}
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4L16 6" /></svg>
          {/if}
          <strong>
            {#if relay === false}{t.relayOff({ name })}
            {:else if own}{connection.status === 'ready' ? t.ownConnected : t.ownNoModel}
            {:else}{connection.status === 'ready' ? t.connected({ name }) : t.noModel({ name })}{/if}
          </strong>
          <span>{stored ? t.keyEnds({ last: stored.key.slice(-4) }) : t.noKey}</span>
        </span>
        {#if stored}<span>{stored.lifetime === 'device' ? t.device : t.tab}</span>{/if}
        {#if own}<span class="wide-line">{t.address}: {services.settings.current.customServer}</span>{/if}
        {#if info?.relayed && relay !== null}<span class="wide-line">{relay ? t.relayed : t.relayOffBody}</span>{/if}
      </div>

      {#if relay === true && (models || current)}
        <ModelPicker
          models={choices} bind:value={selected} onchange={chooseModel}
          error={models && current && !inList ? t.modelGone : undefined}
        />
      {/if}

      <div class="row">
        {#if relay === true && !models}
          <Button variant={current ? 'quiet' : 'primary'} busy={loading} onclick={() => listModels(false)}>{current ? t.changeModel : t.loadModels}</Button>
        {/if}
        {#if relay === true}
          <Button variant="quiet" busy={loading} onclick={() => listModels(true)}>{t.test}</Button>
        {/if}
        <Button variant={relay === false ? 'primary' : 'plain'} onclick={() => (dialog = true)}>{t.change}</Button>
        <Button variant="plain" onclick={() => (confirming = true)}>{own ? t.removeServer : t.forget}</Button>
      </div>

      {#if loading}<Loading label={own ? t.testingOwn : t.testing} />{/if}
    {/if}

    {#if failure}
      {const message = $derived(aiErrorMessage(failure.code, provider, failure.retryAfterMs))}
      <Notice tone="alarm" role="alert"><strong>{message.title}.</strong> {message.body}</Notice>
    {/if}
    <p role="status">
      {#if note === 'works'}
        {const count = $derived(formatNumber(models?.length ?? 0))}
        {info?.keyCheckedOnUse ? t.listedOnly({ name, count }) : own ? t.ownWorks({ count }) : t.works({ count })}
      {:else if note === 'saved'}{t.modelSaved}
      {:else if note === 'forgotten'}{t.forgotten}
      {:else if note === 'removed'}{t.serverRemoved}{/if}
    </p>
  </div>
</Sheet>

<ConnectDialog
  {services} bind:open={dialog}
  onConnected={reset} onclose={() => changes++}
/>

<Dialog bind:open={confirming} title={own ? t.removeTitle : t.forgetTitle}>
  <p>{own ? t.removeBody : t.forgetBody({ name })}</p>
  <div class="row">
    <Button variant="danger" onclick={forget}>{own ? t.removeServer : t.forget}</Button>
    <Button variant="bare" onclick={() => (confirming = false)}>{t.cancel}</Button>
  </div>
</Dialog>

<style>
  .inner {
    display: flex;
    flex-direction: column;
    gap: var(--gap-sheet);
    min-width: 0;
  }

  .body {
    max-width: 56ch;
  }

  .state {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 6px 12px;
    padding: 16px 20px;
    border-radius: var(--radius-chip);
    overflow-wrap: anywhere;
    forced-color-adjust: none;
  }

  .wide-line {
    flex-basis: 100%;
  }

  svg {
    fill: none;
    stroke: currentColor;
    stroke-width: 3;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  p[role='status']:empty {
    position: absolute;
  }
</style>
