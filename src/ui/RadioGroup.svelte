<script lang="ts" generics="Value extends string">
  interface Props {
    legend: string;
    /** legend yalnızca ekran okuyucuya verilir. */
    hideLegend?: boolean;
    value: Value;
    options: readonly { value: Value; label: string; lang?: string }[];
    /** row: yan yana; column: alt alta; chips: büyük seçim kutuları; grid: eşit sütunlu seçim kutuları. */
    layout?: 'row' | 'column' | 'chips' | 'grid';
    disabled?: boolean;
    onchange?: (value: Value) => void;
  }

  let {
    legend, hideLegend = false, value = $bindable(), options, layout = 'row', disabled = false, onchange,
  }: Props = $props();
  const uid = $props.id();
</script>

<fieldset {disabled}>
  <legend class={{ 'sr-only': hideLegend }}>{legend}</legend>
  <div class={layout === 'grid' ? 'chips grid' : layout}>
    {#each options as option (option.value)}
      <label lang={option.lang}>
        <input type="radio" name={uid} value={option.value} bind:group={value} onchange={() => onchange?.(option.value)} />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  fieldset {
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }

  legend {
    padding: 0 0 6px;
    font-weight: 700;
  }

  .row {
    gap: 4px 22px;
  }

  .column {
    display: flex;
    flex-direction: column;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  label {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: var(--control-height);
    cursor: pointer;
  }

  label:hover span {
    text-decoration: underline;
    text-underline-offset: 4px;
  }

  input {
    flex: none;
    width: 21px;
    height: 21px;
    margin: 0;
    accent-color: var(--ink);
  }

  .chips label {
    flex: 1 1 130px;
    padding: 15px 18px;
    border-radius: var(--radius-chip);
    background: var(--soft);
    font-weight: 700;
  }

  .chips.grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .grid label {
    gap: 8px;
    padding: 12px;
    overflow-wrap: anywhere;
    line-height: 1.25;
  }

  @media (min-width: 701px) {
    .chips.grid {
      grid-template-columns: repeat(4, minmax(0, 1fr));
    }
  }

  /* Geniş ekranda dört sütun, en dar ekranda iki sütun: ad seçim noktasının altına iner. */
  @media (min-width: 701px), (max-width: 359px) {
    .grid label {
      flex-direction: column;
      align-items: flex-start;
    }
  }

  .chips label:has(:checked) {
    background: var(--kind-goal);
    color: var(--on-colour);
    forced-color-adjust: none;
  }

  .chips label:has(:checked) input {
    accent-color: var(--on-colour);
    color-scheme: light;
  }

  .chips label:has(:focus-visible) {
    outline: var(--focus-width) solid var(--ink);
    outline-offset: 3px;
  }

  .chips input:focus-visible {
    outline: none;
  }
</style>
