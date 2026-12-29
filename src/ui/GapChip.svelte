<script lang="ts">
  interface Props { label: string; href?: string; onclick?: () => void }
  const { label, href, onclick }: Props = $props();
</script>

{#if href !== undefined}
  <a {href} {onclick}>{label}</a>
{:else if onclick}
  <button type="button" {onclick}>{label}</button>
{:else}
  <span>{label}</span>
{/if}

<style>
  a,
  button,
  span {
    display: inline-block;
    padding: 1px 14px;
    border: 3px dashed var(--alarm);
    border-radius: var(--radius-step);
    background: transparent;
    color: var(--alarm);
    font-weight: 700;
    line-height: 1.3;
    text-decoration: none;
  }

  /* Satır içinde görünüm küçük kalır, dokunma alanı 44 pikseli bulur. */
  a,
  button {
    position: relative;
  }

  a::after,
  button::after {
    content: '';
    position: absolute;
    inset: min(-3px, calc((100% - var(--control-height)) / 2)) -3px;
  }
</style>
