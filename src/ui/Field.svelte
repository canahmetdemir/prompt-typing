<script lang="ts">
  import type { Snippet } from 'svelte';

  export interface FieldIds { id: string; describedby: string | undefined; invalid: boolean }
  interface Props {
    label: string;
    hint?: string;
    error?: string;
    children: Snippet<[FieldIds]>;
  }

  const { label, hint, error, children }: Props = $props();
  const uid = $props.id();
  const describedby = $derived(
    [hint && `${uid}-hint`, error && `${uid}-error`].filter(Boolean).join(' ') || undefined,
  );
</script>

<div>
  <label for={uid}>{label}</label>
  {@render children({ id: uid, describedby, invalid: Boolean(error) })}
  {#if hint}<p id="{uid}-hint" class="muted">{hint}</p>{/if}
  <p id="{uid}-error" class="error" aria-live="polite">{error}</p>
</div>

<style>
  div {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
  }

  label {
    font-weight: 700;
  }

  .error {
    color: var(--alarm);
    font-weight: 600;
  }

  .error:empty {
    position: absolute;
  }
</style>
