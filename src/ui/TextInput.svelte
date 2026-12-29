<script lang="ts">
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Props extends Omit<HTMLInputAttributes, 'value'> {
    label: string;
    value: string;
    hint?: string;
    error?: string;
    element?: HTMLInputElement;
  }

  let { label, value = $bindable(), hint, error, element = $bindable(), ...rest }: Props = $props();
</script>

<Field {label} {hint} {error}>
  {#snippet children(field)}
    <input
      bind:this={element} bind:value {...rest} id={field.id}
      aria-describedby={field.describedby} aria-invalid={field.invalid || undefined}
    />
  {/snippet}
</Field>

<style>
  input {
    width: 100%;
    min-height: 54px;
    padding: 0 16px;
    border: 2.5px solid var(--control-line);
    border-radius: var(--radius-control);
    background: var(--sheet);
    color: var(--ink);
  }

  input:hover:not(:disabled) {
    border-color: var(--muted);
  }

  input[aria-invalid] {
    border-color: var(--alarm);
  }
</style>
