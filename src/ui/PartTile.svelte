<script lang="ts">
  import type { PointKind } from '../contracts/content.ts';
  import { pick } from '../i18n/index.ts';
  import { kindLabels } from './labels.ts';

  // <ul class="tiles"> içinde kullanılır.
  // lang: ipucu arayüzden farklı dildeyse.
  const { kind, hint, lang }: { kind: PointKind; hint: string; lang?: string } = $props();
  const names = $derived(pick(kindLabels));
</script>

<li class="toned" data-kind={kind}>
  <strong>{names[kind]}</strong>
  <span {lang}>{hint}</span>
</li>

<style>
  li {
    display: flex;
    flex: 1;
    flex-direction: column;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    min-height: 96px;
    padding: 18px 22px;
    border-radius: var(--radius-tile);
    overflow-wrap: break-word;
    forced-color-adjust: none;
  }

  strong {
    font-family: var(--font-display);
    font-size: 23px;
    line-height: 1.1;
  }
</style>
