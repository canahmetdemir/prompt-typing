<script lang="ts">
  import { POINT_KINDS, type PointKind } from '../contracts/content.ts';
  import { pick } from '../i18n/index.ts';
  import { kindLabels, uiMessages } from './labels.ts';
  import { kindFill } from './tone.ts';

  interface Props {
    text: string;
    /** Cümlenin taşıdığı parçalar. */
    kinds: readonly PointKind[];
    /** Seçili parça; düğme bu parça cümlede varsa basılı görünür. */
    selected: PointKind;
    onclick: () => void;
    lang?: string;
  }

  const { text, kinds, selected, onclick, lang }: Props = $props();
  const names = $derived(pick(kindLabels));
  const t = $derived(pick(uiMessages));
  const ordered = $derived(POINT_KINDS.filter((k) => kinds.includes(k)));
</script>

<button
  type="button" aria-pressed={kinds.includes(selected)} {onclick}
  class={{ marked: ordered.length > 0 }} style:background-image={kindFill(ordered)}
>
  <span {lang}>{text}</span>
  <span class="sr-only">({ordered.length ? ordered.map((k) => names[k]).join(', ') : t.unmarked})</span>
</button>

<style>
  button {
    min-height: var(--control-height);
    max-width: 100%;
    padding: 12px 20px;
    border: 0;
    border-radius: var(--radius-chip);
    background: var(--soft) no-repeat left / 0 100%;
    font-size: var(--text-sentence);
    font-weight: 500;
    line-height: 1.35;
    letter-spacing: -0.01em;
    text-align: start;
    overflow-wrap: break-word;
    /* Kullanıcının verdiği renk cümlenin üstünden süpürülür. */
    transition: background-size 0.22s ease-out;
    forced-color-adjust: none;
  }

  .marked {
    background-size: 100% 100%;
    color: var(--on-colour);
  }

  button:active {
    transform: translateY(1px);
  }
</style>
