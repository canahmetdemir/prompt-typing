<script lang="ts" generics="Value extends string">
  interface Props {
    label: string;
    value: Value;
    options: readonly { value: Value; label: string }[];
    onchange: (value: Value) => void;
  }

  const { label, value, options, onchange }: Props = $props();
</script>

<div class="row" role="group" aria-label={label}>
  {#each options as option (option.value)}
    <button type="button" aria-pressed={option.value === value} onclick={() => onchange(option.value)}>
      {option.label}
    </button>
  {/each}
</div>

<style>
  div {
    gap: 8px;
  }

  button {
    min-height: var(--control-height);
    padding: 10px 18px;
    border: 0;
    border-radius: var(--radius-control);
    background: var(--sheet);
    font-weight: 600;
  }

  button[aria-pressed='true'] {
    background: var(--ink);
    color: var(--sheet);
  }

  button:active {
    transform: translateY(1px);
  }
</style>
