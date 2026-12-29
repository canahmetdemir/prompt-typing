<script lang="ts">
  import { pick } from '../i18n/index.ts';
  import { uiMessages } from './labels.ts';

  const { label }: { label?: string } = $props();
  const t = $derived(pick(uiMessages));
</script>

<p role="status">
  <span class="bars" aria-hidden="true"><i data-kind="goal"></i><i data-kind="context"></i><i data-kind="result"></i></span>
  {label ?? t.loading}
</p>

<style>
  p {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: var(--pad-surface) 10px;
    color: var(--muted);
  }

  .bars {
    display: flex;
    gap: 5px;
  }

  i {
    width: 14px;
    height: 14px;
    border-radius: 5px;
    background: var(--tone);
    animation: pulse 0.9s ease-in-out infinite alternate;
  }

  i:nth-child(2) { animation-delay: 0.15s; }
  i:nth-child(3) { animation-delay: 0.3s; }

  @keyframes pulse {
    to {
      opacity: 0.3;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    i {
      animation: none;
    }
  }
</style>
