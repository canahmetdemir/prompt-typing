<script lang="ts">
  import type { PointKind } from '../contracts/content.ts';
  import { pick } from '../i18n/index.ts';
  import { kindLabels } from './labels.ts';

  interface Props {
    kinds: readonly PointKind[];
    value: PointKind;
    /** Grubun erişilebilir adı. */
    label: string;
    onchange?: (kind: PointKind) => void;
  }

  let { kinds, value = $bindable(), label, onchange }: Props = $props();
  const uid = $props.id();
  const names = $derived(pick(kindLabels));
</script>

<div role="radiogroup" aria-label={label}>
  {#each kinds as kind (kind)}
    <label class="toned" data-kind={kind}>
      <input type="radio" name={uid} value={kind} bind:group={value} onchange={() => onchange?.(kind)} />
      <span>{names[kind]}</span>
    </label>
  {/each}
</div>

<style>
  div {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  label {
    display: flex;
    flex: 1 1 150px;
    align-items: center;
    gap: 10px;
    min-height: 50px;
    padding: 14px 18px;
    border-radius: var(--radius-chip);
    font-weight: 700;
    line-height: 1.2;
    cursor: pointer;
    forced-color-adjust: none;
  }

  label:hover {
    filter: brightness(0.95);
  }

  label:has(:checked) {
    box-shadow: 0 0 0 4px var(--sheet), 0 0 0 8px var(--ink);
  }

  label:has(:focus-visible) {
    outline: var(--focus-width) solid var(--ink);
    outline-offset: 12px;
  }

  input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--on-colour);
    color-scheme: light;
  }

  input:focus-visible {
    outline: none;
  }

  @media (max-width: 700px) {
    div {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
