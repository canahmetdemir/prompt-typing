<script lang="ts">
  import type { PointKind } from '../contracts/content.ts';
  import { pick } from '../i18n/index.ts';
  import { kindLabels, uiMessages } from './labels.ts';

  interface Props {
    kind: PointKind;
    /** missing: kullanıcının işaretlemediği parça. */
    state?: 'filled' | 'outlined' | 'missing';
    /** filled ve outlined için metin. */
    text?: string;
    /** Örnek sütunu: telefonda çerçeveli olur ve adının önüne "Örnekte:" gelir. */
    example?: boolean;
    /** missing çağrısının hedefi: href veya onclick. */
    href?: string;
    onclick?: () => void;
    /** missing çağrısının metni. */
    action?: string;
  }

  const { kind, state = 'filled', text = '', example = false, href, onclick, action }: Props = $props();
  const names = $derived(pick(kindLabels));
  const t = $derived(pick(uiMessages));
</script>

{#snippet missing()}
  <span class="name">{names[kind]}</span>
  <span class="action">{action ?? t.addSentence}</span>
{/snippet}

{#if state === 'missing'}
  {#if href !== undefined}
    <a class="cell missing" data-kind={kind} {href} {onclick}>{@render missing()}</a>
  {:else if onclick}
    <button type="button" class="cell missing" data-kind={kind} {onclick}>{@render missing()}</button>
  {:else}
    <div class="cell missing" data-kind={kind}>{@render missing()}</div>
  {/if}
{:else}
  <div class={['cell', state, { example }]} data-kind={kind}>
    <h3>{#if example}<span class="prefix">{t.inExample}</span>{/if}{names[kind]}</h3>
    <p>{text}</p>
  </div>
{/if}

<style>
  .cell {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: 0;
    border-radius: var(--radius-cell);
    overflow-wrap: break-word;
    forced-color-adjust: none;
  }

  h3,
  .name {
    font-family: var(--font-ui);
    font-size: 16px;
    font-weight: 600;
    line-height: 1.5;
  }

  p {
    font-weight: 500;
    white-space: pre-wrap;
  }

  .filled,
  .outlined {
    padding: 16px 22px 20px;
  }

  .filled {
    background: var(--tone);
    color: var(--on-tone);
  }

  .outlined {
    box-shadow: inset 0 0 0 3px var(--tone);
  }

  button.missing {
    align-items: flex-start;
  }

  .missing {
    padding: 13px 19px 17px;
    border: 3px dashed var(--alarm);
    background: transparent;
    color: var(--alarm);
    text-align: start;
    text-decoration: none;
  }

  .action {
    font-weight: 700;
  }

  .prefix {
    display: none;
  }

  @media (max-width: 700px) {
    .example {
      background: transparent;
      box-shadow: inset 0 0 0 3px var(--tone);
      color: var(--ink);
    }

    .prefix {
      display: inline;
    }
  }
</style>
