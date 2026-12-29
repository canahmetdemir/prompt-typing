<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props { size?: 'hero' | 'xl' | 'lg' | 'md'; children: Snippet }
  const { size = 'xl', children }: Props = $props();
</script>

<h1 class={size}>{@render children()}</h1>

<style>
  h1 {
    font-weight: 800;
    font-stretch: 82%;
    line-height: 0.96;
    letter-spacing: -0.02em;
    overflow-wrap: break-word;
  }

  .hero {
    font-size: var(--text-title-hero);
    line-height: 0.9;
  }

  .xl { font-size: var(--text-title-xl); }
  .lg { font-size: var(--text-title-lg); }
  .md { font-size: var(--text-title-md); }
</style>
