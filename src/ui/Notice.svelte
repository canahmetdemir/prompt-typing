<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    tone?: 'plain' | 'attention' | 'success' | 'alarm';
    role?: 'status' | 'alert';
    children: Snippet;
    actions?: Snippet;
  }

  const { tone = 'plain', role, children, actions }: Props = $props();
</script>

<div class={tone} {role}>
  <p>{@render children()}</p>
  {#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
  div:not(.actions) {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: center;
    gap: 10px 20px;
    padding: 14px 14px 14px 24px;
    border-radius: var(--radius-cell);
  }

  .plain { background: var(--sheet); }

  .attention,
  .success {
    color: var(--on-colour);
    --focus-colour: var(--on-colour);
  }

  .attention { background: var(--kind-form); }
  .success { background: var(--kind-goal); }

  .alarm {
    border: 3px dashed var(--alarm);
    background: var(--sheet);
    color: var(--alarm);
  }

  p {
    flex: 1 1 300px;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
</style>
