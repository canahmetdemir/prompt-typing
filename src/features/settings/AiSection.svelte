<script lang="ts">
  import { onMount } from 'svelte';
  import { isAiError, loadAiClient } from '../../ai/index.ts';
  import type { AiErrorCode, AiModel } from '../../contracts/ai.ts';
  import type { AppServices } from '../../contracts/app.ts';
  import { aiErrorMessage, ConnectDialog, connectionState, providerName } from '../../connect/index.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { Button, Dialog, Loading, Notice, SectionTitle, Select, Sheet } from '../../ui/index.ts';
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
  let note = $state<'works' | 'saved' | 'forgotten' | null>(null);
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
    return connection.status === 'none' ? null : services.keys.get(connection.provider);
  });
  const name = $derived(connection.status === 'none' ? '' : providerName(connection.provider));
  const current = $derived(connection.status === 'ready' ? connection.model : '');
  const inList = $derived(models?.some((m) => m.id === current) ?? false);
  const options = $derived.by(() => {
    const listed = (models ?? (current ? [{ id: current, label: current }] : []))
      .map((m) => ({ value: m.id, label: m.label }));
    // Listede olmayan seçim, sessizce başka bir modele dönmüş gibi görünmesin.
    return inList || (!models && current) ? listed : [{ value: '', label: '—' }, ...listed];
  });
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
    if (request || connection.status === 'none' || !stored) return;
    const own = (request = new AbortController());
    loading = true;
    failure = null;
    note = null;
    try {
      const client = await loadAiClient(connection.provider, stored.key);
      const list = await client.listModels(own.signal);
      if (own.signal.aborted) return;
      models = list;
      if (announce) note = 'works';
    } catch (error) {
      if (own.signal.aborted) return;
      failure = isAiError(error)
        ? { code: error.code, retryAfterMs: error.retryAfterMs }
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
    services.keys.forget(connection.provider);
    services.settings.update({ ai: null });
    reset();
    note = 'forgotten';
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
      <div class="state toned" data-kind={connection.status === 'ready' ? 'goal' : 'form'}>
        <span class="row">
          {#if connection.status === 'ready'}
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10.5l4 4L16 6" /></svg>
          {/if}
          <strong>{connection.status === 'ready' ? t.connected({ name }) : t.noModel({ name })}</strong>
          <span>{t.keyEnds({ last: stored?.key.slice(-4) ?? '' })}</span>
        </span>
        <span>{stored?.lifetime === 'device' ? t.device : t.tab}</span>
      </div>

      {#if models || current}
        <Select
          label={t.model} bind:value={selected} {options} onchange={chooseModel}
          error={models && current && !inList ? t.modelGone : undefined}
        />
      {/if}

      <div class="row">
        {#if !models}
          <Button variant={current ? 'quiet' : 'primary'} busy={loading} onclick={() => listModels(false)}>{current ? t.changeModel : t.loadModels}</Button>
        {/if}
        <Button variant="quiet" busy={loading} onclick={() => listModels(true)}>{t.test}</Button>
        <Button variant="plain" onclick={() => (dialog = true)}>{t.change}</Button>
        <Button variant="plain" onclick={() => (confirming = true)}>{t.forget}</Button>
      </div>

      {#if loading}<Loading label={t.testing} />{/if}
    {/if}

    {#if failure}
      {const message = $derived(aiErrorMessage(failure.code, name, failure.retryAfterMs))}
      <Notice tone="alarm" role="alert"><strong>{message.title}.</strong> {message.body}</Notice>
    {/if}
    <p role="status">
      {#if note === 'works'}{t.works({ count: formatNumber(models?.length ?? 0) })}
      {:else if note === 'saved'}{t.modelSaved}
      {:else if note === 'forgotten'}{t.forgotten}{/if}
    </p>
  </div>
</Sheet>

<ConnectDialog
  {services} bind:open={dialog}
  onConnected={reset} onclose={() => changes++}
/>

<Dialog bind:open={confirming} title={t.forgetTitle}>
  <p>{t.forgetBody({ name })}</p>
  <div class="row">
    <Button variant="danger" onclick={forget}>{t.forget}</Button>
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
