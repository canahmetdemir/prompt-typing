<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';

  interface Props {
    /**
     * primary ve quiet yüzeyde; plain altı çizili, bare çizgisiz metin; plain-alarm yıkıcı bağlantı;
     * danger yıkıcı onay; on-colour ve on-colour-quiet renkli bant üstünde.
     */
    variant?: 'primary' | 'quiet' | 'plain' | 'bare' | 'plain-alarm' | 'danger' | 'on-colour' | 'on-colour-quiet';
    size?: 'md' | 'sm';
    /** Verilirse <a> çizilir. Devre dışıyken yine düğme olur. */
    href?: string;
    type?: 'button' | 'submit';
    disabled?: boolean;
    /** Devre dışı olma nedeni; düğmenin altında görünür. */
    reason?: string;
    busy?: boolean;
    onclick?: (event: MouseEvent) => void;
    rel?: HTMLAnchorAttributes['rel'];
    target?: HTMLAnchorAttributes['target'];
    'aria-describedby'?: HTMLButtonAttributes['aria-describedby'];
    children: Snippet;
  }

  const {
    variant = 'primary', size = 'md', href, type = 'button', disabled = false, reason, busy = false,
    onclick, rel, target, 'aria-describedby': describedby, children,
  }: Props = $props();

  const uid = $props.id();
  const why = $derived(disabled && reason ? `${uid}-why` : undefined);
  const describes = $derived([describedby, why].filter(Boolean).join(' ') || undefined);
</script>

{#snippet content()}
  {@render children()}{#if busy}<span class="busy" aria-hidden="true">…</span>{/if}
{/snippet}

{#if href !== undefined && !disabled}
  <a class={['button', variant, size]} {href} {rel} {target} {onclick} aria-describedby={describes}>
    {@render content()}
  </a>
{:else if why}
  <span class="with-reason">
    <button class={['button', variant, size]} {type} disabled aria-describedby={describes}>{@render content()}</button>
    <span id={why} class="reason">{reason}</span>
  </span>
{:else}
  <button
    class={['button', variant, size]} {type} disabled={disabled || busy} aria-busy={busy || undefined}
    aria-describedby={describes} {onclick}
  >
    {@render content()}
  </button>
{/if}

<style>
  .button {
    display: inline-flex;
    justify-content: center;
    align-items: center;
    gap: 0.3em;
    min-height: var(--control-height);
    border: 0;
    border-radius: var(--radius-button);
    font-weight: 700;
    line-height: 1.3;
    text-align: center;
    text-decoration: none;
  }

  .md {
    padding: 14px 26px;
    font-size: 18px;
  }

  .sm {
    padding: 10px 20px;
    border-radius: var(--radius-control);
    font-size: 16px;
  }

  .button:not(:disabled):active {
    transform: translateY(1px);
  }

  .button:disabled {
    opacity: 0.55;
  }

  .primary {
    background: var(--ink);
    color: var(--sheet);
  }

  .primary:not(:disabled):hover {
    background: color-mix(in srgb, var(--ink) 86%, var(--sheet));
    filter: none;
  }

  .quiet {
    background: var(--soft);
    color: var(--ink);
  }

  .plain,
  .bare,
  .plain-alarm {
    padding-inline: 8px;
    background: transparent;
  }

  .plain,
  .plain-alarm {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .bare:hover {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  .plain-alarm { color: var(--alarm); }

  .danger {
    background: var(--danger);
    color: var(--white);
  }

  .on-colour {
    background: var(--on-colour);
    color: var(--white);
  }

  .on-colour:not(:disabled):hover {
    background: color-mix(in srgb, var(--on-colour) 86%, var(--white));
    filter: none;
  }

  .on-colour-quiet {
    background: var(--on-colour-quiet);
    color: var(--on-colour);
  }

  .on-colour-quiet:not(:disabled):hover {
    background: var(--white);
    filter: none;
  }

  .with-reason {
    display: inline-flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }

  .reason {
    font-size: 15px;
  }
</style>
