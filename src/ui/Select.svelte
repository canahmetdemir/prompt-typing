<script lang="ts">
  import Field from './Field.svelte';

  interface Props {
    label: string;
    value: string;
    options: readonly { value: string; label: string }[];
    hint?: string;
    error?: string;
    disabled?: boolean;
    onchange?: (value: string) => void;
  }

  let { label, value = $bindable(), options, hint, error, disabled, onchange }: Props = $props();
</script>

<Field {label} {hint} {error}>
  {#snippet children(field)}
    <select
      bind:value {disabled} id={field.id} aria-describedby={field.describedby}
      aria-invalid={field.invalid || undefined} onchange={() => onchange?.(value)}
    >
      {#each options as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
  {/snippet}
</Field>

<style>
  select {
    width: 100%;
    max-width: 380px;
    min-height: 50px;
    padding: 0 14px;
    border: 2px solid var(--control-line);
    border-radius: var(--radius-control);
    background-color: var(--sheet);
    color: var(--ink);
  }

  select:hover:not(:disabled) {
    border-color: var(--muted);
  }
</style>
