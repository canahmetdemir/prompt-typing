<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    size?: 'sm' | 'md' | 'lg' | 'xl' | 'xxl';
    tone?: 'ink' | 'alarm';
    id?: string;
    children: Snippet;
  }
  const { size = 'lg', tone = 'ink', id, children }: Props = $props();
</script>

<h2 {id} class={[size, tone]}>{@render children()}</h2>

<style>
  h2 {
    font-weight: 700;
    letter-spacing: -0.01em;
    overflow-wrap: break-word;
  }

  .sm { font-size: 23px; }
  .md { font-size: 26px; }
  .lg { font-size: 28px; }
  .xl { font-size: 32px; }
  .xxl { font-size: 38px; }
  .alarm { color: var(--alarm); }
</style>
