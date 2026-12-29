<script lang="ts">
  import { tick } from 'svelte';
  import { PROVIDERS } from '../ai/index.ts';
  import type { AiModel, KeyLifetime, ProviderId } from '../contracts/ai.ts';
  import type { AppServices } from '../contracts/app.ts';
  import { pick } from '../i18n/index.ts';
  import { Button, Dialog, RadioGroup, Select, TextInput } from '../ui/index.ts';
  import { checkKey } from './connection.ts';
  import { aiErrorMessage } from './errors.ts';
  import { messages } from './messages.ts';
  import { providerName, SHORT_NAMES } from './providers.ts';

  interface Props {
    services: AppServices;
    open: boolean;
    onConnected?: (provider: ProviderId, model: string) => void;
    onclose?: () => void;
  }

  let { services, open = $bindable(), onConnected, onclose }: Props = $props();

  let provider = $state<ProviderId>('anthropic');
  let lifetime = $state<KeyLifetime>('tab');
  let key = $state('');
  let models = $state.raw<readonly AiModel[] | null>(null);
  let model = $state('');
  let failure = $state.raw<'empty' | { code: Parameters<typeof aiErrorMessage>[0]; retryAfterMs: number | null } | null>(null);
  let request = $state.raw<AbortController | null>(null);
  let input = $state<HTMLInputElement>();
  let picker = $state<HTMLFormElement>();

  const t = $derived(pick(messages));
  const short = $derived(SHORT_NAMES[provider]);
  const keyUrl = $derived(PROVIDERS.find((p) => p.id === provider)?.keyUrl);
  const error = $derived.by(() => {
    if (failure === null) return undefined;
    if (failure === 'empty') return t.keyMissing;
    const text = aiErrorMessage(failure.code, providerName(provider), failure.retryAfterMs);
    return `${text.title}. ${text.body}`;
  });

  // Pencere kapanınca (nasıl kapanırsa kapansın) istek durur ve yazılan anahtar bellekten silinir.
  $effect(() => {
    if (!open) return;
    return () => {
      request?.abort();
      request = null;
      key = '';
      models = null;
      failure = null;
    };
  });

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    if (request) return;
    if (key.trim() === '') {
      failure = 'empty';
      input?.focus();
      return;
    }
    failure = null;
    const controller = (request = new AbortController());
    const result = await checkKey({ provider, key, lifetime }, services.keys, controller.signal);
    if (controller.signal.aborted) return;
    request = null;
    if (result.ok) {
      key = '';
      models = result.models;
      model = result.models[0]!.id;
      // Anahtar formu kalkınca odak kaybolmasın.
      await tick();
      picker?.querySelector('select')?.focus();
    } else {
      failure = result;
      await tick();
      input?.focus();
    }
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    services.settings.update({ ai: { provider, model } });
    onConnected?.(provider, model);
    open = false;
  }
</script>

<Dialog bind:open title={t.title} {onclose}>
  {#if models === null}
    <form onsubmit={connect} novalidate>
      <RadioGroup
        legend={t.provider} hideLegend layout="chips" bind:value={provider} disabled={request !== null}
        options={PROVIDERS.map((p) => ({ value: p.id, label: providerName(p.id) }))}
        onchange={() => (failure = null)}
      />
      <div class="key">
        <TextInput
          label={t.key} bind:value={key} bind:element={input} {error} type="password" name="api-key"
          autocomplete="off" autocapitalize="off" spellcheck={false} readonly={request !== null}
        />
        <a href={keyUrl} target="_blank" rel="noopener noreferrer">{t.createKey(short)}</a>
      </div>
      <RadioGroup
        legend={t.lifetime} hideLegend layout="column" bind:value={lifetime} disabled={request !== null}
        options={[{ value: 'tab', label: t.tab }, { value: 'device', label: t.device }]}
      />
      <p class="note">{t.note(short)}</p>
      <div class="row">
        <Button type="submit" busy={request !== null}>{t.connect}</Button>
        <Button variant="bare" onclick={() => (open = false)}>{t.cancel}</Button>
        <span class="sr-only" role="status">{request ? t.connecting : ''}</span>
      </div>
    </form>
  {:else}
    <form onsubmit={save} bind:this={picker}>
      <p role="status">{t.chooseModel(short)}</p>
      <Select label={t.model} bind:value={model} options={models.map((m) => ({ value: m.id, label: m.label }))} />
      <div class="row">
        <Button type="submit">{t.save}</Button>
        <Button variant="bare" onclick={() => (open = false)}>{t.cancel}</Button>
      </div>
    </form>
  {/if}
</Dialog>

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .key {
    display: flex;
    flex-direction: column;
    align-items: stretch;
  }

  a {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
  }

  .note {
    padding: 16px 20px;
    border-radius: var(--radius-chip);
    background: var(--soft);
    font-size: 16px;
  }
</style>
