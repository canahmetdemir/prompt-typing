<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { normalizeServerUrl, PROVIDERS } from '../ai/index.ts';
  import type { AiModel, KeyLifetime, ProviderId } from '../contracts/ai.ts';
  import type { AppServices } from '../contracts/app.ts';
  import { pick } from '../i18n/index.ts';
  import { Button, Dialog, RadioGroup, TextInput } from '../ui/index.ts';
  import { checkKey, rememberServer } from './connection.ts';
  import { aiErrorMessage, listErrorCode } from './errors.ts';
  import { messages } from './messages.ts';
  import ModelPicker from './ModelPicker.svelte';
  import { providerInfo, providerName, shortName, textPath } from './providers.ts';
  import { loadRelayStatus, relayOn } from './relay.svelte.ts';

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
  let address = $state('');
  let addressError = $state<'missing' | 'invalid' | null>(null);
  let modelMissing = $state(false);
  let models = $state.raw<readonly AiModel[] | null>(null);
  let model = $state('');
  let failure = $state.raw<'empty' | { code: Parameters<typeof aiErrorMessage>[0]; retryAfterMs: number | null } | null>(null);
  let request = $state.raw<AbortController | null>(null);
  let input = $state<HTMLInputElement>();
  let addressInput = $state<HTMLInputElement>();
  let picker = $state<HTMLFormElement>();

  const t = $derived(pick(messages));
  // NVIDIA yalnız geçidi açık sunucuda sunulur.
  const offered = $derived(PROVIDERS.filter((p) => !p.relayed || relayOn() === true));
  const info = $derived(providerInfo(provider));
  const short = $derived(shortName(provider));
  const path = $derived(textPath(provider));
  const own = $derived(path === 'own');
  const error = $derived.by(() => {
    if (failure === null) return undefined;
    if (failure === 'empty') return t.keyMissing;
    const text = aiErrorMessage(failure.code, provider, failure.retryAfterMs);
    return `${text.title}. ${text.body}`;
  });

  // Pencere kapanınca (nasıl kapanırsa kapansın) istek durur ve yazılan anahtar bellekten silinir.
  $effect(() => {
    if (!open) return;
    address = untrack(() => services.settings.current.customServer ?? '');
    void loadRelayStatus();
    return () => {
      request?.abort();
      request = null;
      key = '';
      models = null;
      failure = null;
      addressError = null;
      modelMissing = false;
    };
  });

  // Bir sağlayıcı için yazılan anahtar başkasına gitmesin.
  function switched() {
    key = '';
    failure = null;
    addressError = null;
  }

  async function connect(event: SubmitEvent) {
    event.preventDefault();
    if (request) return;
    const baseUrl = own ? normalizeServerUrl(address) : null;
    if (own && baseUrl === null) {
      addressError = address.trim() === '' ? 'missing' : 'invalid';
      addressInput?.focus();
      return;
    }
    addressError = null;
    if (key.trim() === '' && !info.keyOptional) {
      failure = 'empty';
      input?.focus();
      return;
    }
    failure = null;
    const controller = (request = new AbortController());
    const result = await checkKey({ provider, key, lifetime, baseUrl }, services.keys, controller.signal);
    if (controller.signal.aborted) return;
    request = null;
    if (result.ok) {
      if (baseUrl !== null) rememberServer(services, baseUrl);
      key = '';
      models = result.models;
      model = info.chooseModel && result.models.length > 1 ? '' : result.models[0]!.id;
      // Anahtar formu kalkınca odak kaybolmasın.
      await tick();
      picker?.querySelector<HTMLElement>('input, select')?.focus();
    } else {
      failure = { code: listErrorCode(provider, result.code), retryAfterMs: result.retryAfterMs };
      await tick();
      (own && failure.code === 'network' ? addressInput : input)?.focus();
    }
  }

  function save(event: SubmitEvent) {
    event.preventDefault();
    if (model === '') {
      modelMissing = true;
      picker?.querySelector('select')?.focus();
      return;
    }
    services.settings.update({ ai: { provider, model } });
    onConnected?.(provider, model);
    open = false;
  }
</script>

<Dialog bind:open title={t.title} {onclose}>
  {#if models === null}
    <form onsubmit={connect} novalidate>
      <RadioGroup
        legend={t.provider} hideLegend layout="grid" bind:value={provider} disabled={request !== null}
        options={offered.map((p) => ({ value: p.id, label: p.id === 'custom' ? t.ownChip : providerName(p.id) }))}
        onchange={switched}
      />
      {#if own}
        <TextInput
          label={t.address} bind:value={address} bind:element={addressInput} hint={t.addressHint} type="url"
          name="server-address" placeholder="http://localhost:8000/v1" autocomplete="off" autocapitalize="off"
          spellcheck={false} readonly={request !== null}
          error={addressError === 'missing' ? t.addressMissing : addressError ? t.addressInvalid : undefined}
        />
      {/if}
      <div class="key">
        <TextInput
          label={info.keyOptional ? t.optionalKey : t.key} bind:value={key} bind:element={input} {error} type="password"
          name="api-key" autocomplete="off" autocapitalize="off" spellcheck={false} readonly={request !== null}
        />
        {#if info.keyUrl}
          <a href={info.keyUrl} target="_blank" rel="noopener noreferrer">{t.createKey(short)}</a>
        {/if}
      </div>
      <RadioGroup
        legend={t.lifetime} hideLegend layout="column" bind:value={lifetime} disabled={request !== null}
        options={[{ value: 'tab', label: t.tab }, { value: 'device', label: t.device }]}
      />
      <div class="note">
        {#if path === 'relay'}<p><strong>{t.relayNote}</strong></p>{/if}
        {#if own}
          <p>{t.ownNote}</p>
        {:else}
          <p>{t.note(short)}
            {#if provider === 'anthropic' || provider === 'openai' || provider === 'google'}{t.subscriptions}{/if}</p>
        {/if}
      </div>
      <div class="row">
        <Button type="submit" busy={request !== null}>{t.connect}</Button>
        <Button variant="bare" onclick={() => (open = false)}>{t.cancel}</Button>
        <span class="sr-only" role="status">{request ? own || info.keyCheckedOnUse ? t.listing : t.connecting : ''}</span>
      </div>
    </form>
  {:else}
    <form onsubmit={save} bind:this={picker} novalidate>
      <p role="status">{own ? t.chooseOwn : info.keyCheckedOnUse ? t.chooseUnchecked(short) : t.chooseModel(short)}</p>
      <ModelPicker
        {models} bind:value={model} error={modelMissing && model === '' ? t.modelMissing : undefined}
      />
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
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 16px 20px;
    border-radius: var(--radius-chip);
    background: var(--soft);
    font-size: 16px;
  }
</style>
