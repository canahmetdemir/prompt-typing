<script lang="ts">
  import type { PointKind } from '../contracts/content.ts';

  interface Props {
    kind: PointKind;
    filled: boolean;
    /** dot: tablo satırı; bar: geçmiş ızgarası (genişliği kapsayıcıdan alır). */
    shape?: 'dot' | 'bar';
  }

  // Yalnızca görseldir; kapsayıcı bilgiyi metin veya aria-label ile de vermelidir.
  const { kind, filled, shape = 'dot' }: Props = $props();
</script>

<span class={[shape, { filled }]} data-kind={kind} aria-hidden="true"></span>

<style>
  span {
    display: block;
    border: 2.5px dashed var(--alarm);
    forced-color-adjust: none;
  }

  .filled {
    border: 0;
    background: var(--tone);
  }

  .dot {
    flex: none;
    width: 20px;
    height: 20px;
    border-radius: 7px;
  }

  .bar {
    height: 40px;
    border-radius: 11px;
  }
</style>
