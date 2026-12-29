<script lang="ts">
  import type { Snippet } from 'svelte';
  import SectionTitle from './SectionTitle.svelte';

  interface Props {
    open: boolean;
    title: string;
    /** Esc, geri çağrı veya `open = false` ile kapanınca bir kez çağrılır. */
    onclose?: () => void;
    children: Snippet;
  }

  let { open = $bindable(), title, onclose, children }: Props = $props();
  const uid = $props.id();
  let dialog = $state<HTMLDialogElement>();

  $effect(() => {
    const node = dialog;
    if (!open || !node) return;
    const opener = document.activeElement;
    node.showModal();
    return () => {
      node.close();
      // Pencere ağaçtan kalkarsa tarayıcı odağı geri vermez.
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
      onclose?.();
    };
  });
</script>

{#if open}
  <dialog bind:this={dialog} aria-labelledby="{uid}-title" onclose={() => (open = false)}>
    <SectionTitle size="xxl" id="{uid}-title">{title}</SectionTitle>
    {@render children()}
  </dialog>
{/if}

<style>
  dialog {
    width: min(640px, calc(100% - 28px));
    max-height: calc(100dvh - 28px);
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: clamp(24px, 3vw, 40px);
    border: 0;
    border-radius: var(--radius-band);
    background: var(--sheet);
    color: var(--ink);
  }

  dialog[open] {
    display: flex;
    flex-direction: column;
    gap: 20px;
    animation: rise 0.18s ease-out;
  }

  dialog::backdrop {
    background: var(--backdrop);
  }

  :global(html:has(dialog[open])) {
    overflow: hidden;
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }

  @media (max-width: 700px) {
    dialog {
      width: 100%;
      max-width: 100%;
      margin-bottom: 0;
      padding-bottom: max(24px, env(safe-area-inset-bottom));
      border-end-start-radius: 0;
      border-end-end-radius: 0;
    }
  }
</style>
