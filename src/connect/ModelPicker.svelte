<!-- Model seçimi; uzun listede üstünde süzme kutusu vardır. -->
<script lang="ts">
  import type { AiModel } from '../contracts/ai.ts';
  import { formatNumber, pick } from '../i18n/index.ts';
  import { Select, TextInput } from '../ui/index.ts';
  import { messages } from './messages.ts';
  import { FILTER_FROM, filterModels } from './models.ts';

  interface Props {
    models: readonly AiModel[];
    value: string;
    error?: string;
    onchange?: (value: string) => void;
  }

  let { models, value = $bindable(), error, onchange }: Props = $props();
  const t = $derived(pick(messages));

  let query = $state('');
  const long = $derived(models.length >= FILTER_FROM);
  const shown = $derived(long ? filterModels(models, query, value) : models);
  // Seçim yoksa ilk model seçiliymiş gibi görünmesin.
  const options = $derived([
    ...(value === '' ? [{ value: '', label: t.choose }] : []),
    ...shown.map((m) => ({ value: m.id, label: m.label })),
  ]);
  const matches = $derived(query.trim() === '' ? null : filterModels(models, query, '').length);
</script>

{#if long}
  <div>
    <TextInput
      label={t.filter} bind:value={query} type="search" name="model-filter" autocomplete="off" spellcheck={false}
      onkeydown={(event) => event.key === 'Enter' && event.preventDefault()}
    />
    <p class="muted" role="status">
      {matches === null ? '' : matches === 0 ? t.noMatch : t.matches({ count: formatNumber(matches) })}
    </p>
  </div>
{/if}
<Select label={t.model} bind:value {options} {error} {onchange} />

<style>
  p:empty {
    position: absolute;
  }
</style>
