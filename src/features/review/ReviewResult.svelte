<script lang="ts">
  import type { Attempt, AttemptVersion } from '../../contracts/data.ts';
  import type { PointKind } from '../../contracts/content.ts';
  import { MAX_VERSIONS } from '../../contracts/limits.ts';
  import { providerName, textPath } from '../../connect/index.ts';
  import { pick } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, kindLabels, MarkedText, Notice, SectionTitle, Sheet } from '../../ui/index.ts';
  import { gapLabels, messages } from './messages.ts';
  import { gapKinds } from './review.ts';

  interface Props {
    attempt: Attempt;
    index: number;
    review: NonNullable<AttemptVersion['review']>;
    saved: boolean;
    onask: () => void;
  }

  const { attempt, index, review, saved, onask }: Props = $props();
  const t = $derived(pick(messages));
  const names = $derived(pick(kindLabels));
  const gapText = $derived(pick(gapLabels));

  const version = $derived(attempt.versions[index]!);
  const id = $derived(encodeURIComponent(attempt.id));
  const reviseHref = $derived(`/task/${encodeURIComponent(attempt.taskId)}?attempt=${id}`);
  const complete = $derived(review.missing.length === 0);
  const tone = $derived<PointKind>(review.missing[0]?.kind ?? 'goal');
  const gaps = $derived(gapKinds(review, version.marks).map((kind) => ({
    at: version.text.length, label: gapText[kind], href: reviseHref,
  })));
  const own = $derived(textPath(review.source.provider) === 'own');
  const full = $derived(attempt.versions.length >= MAX_VERSIONS);
</script>

{#snippet note(title: string, text: string, kind: PointKind | null)}
  <Sheet as="div" size="note" kind={kind ?? undefined}>
    <SectionTitle size="sm">{title}</SectionTitle>
    <p class="text">{text}</p>
  </Sheet>
{/snippet}

<div class="stack grow">
  <Band kind={tone}>
    <BigTitle size="lg">{review.headline}</BigTitle>
    <p class="lead">{review.tip}</p>
  </Band>

  {#if !saved}
    <Notice tone="alarm" role="alert">{t.notSaved}</Notice>
  {/if}

  <div class="split">
    <Sheet class="wide" label={t.marked}>
      <div class="grow">
        <MarkedText text={version.text} marks={version.marks} {gaps} lang={attempt.lang} />
      </div>
      <div class="row between">
        <div class="row">
          {#if complete}
            <Button href="/">{t.next}</Button>
            <Button variant="quiet" href="/attempt/{id}/run?v={index + 1}">{t.run}</Button>
            <Button variant="plain" href={reviseHref} disabled={full} reason={t.reviseLimit}>{t.revise}</Button>
          {:else}
            <Button href={reviseHref} disabled={full} reason={t.reviseLimit}>{t.revise}</Button>
            <Button variant="quiet" href="/attempt/{id}/run?v={index + 1}">{t.run}</Button>
          {/if}
        </div>
        <p class="muted">{t.writtenBy({ name: providerName(review.source.provider), model: review.source.model, own })}</p>
      </div>
      <div class="row">
        <Button variant="plain" onclick={onask}>{t.askAgain}</Button>
        <span class="muted">{t.askAgainNote({ free: own })}</span>
      </div>
    </Sheet>

    <aside class="narrow" aria-label={t.notes}>
      {@render note(t.understood, review.understood, null)}
      {#each review.clear as item, i (i)}
        {@render note(item.kind ? t.clearKind({ label: names[item.kind] }) : t.clearOther, item.text, item.kind)}
      {/each}
      {#each review.missing.slice(1) as item, i (i)}
        {@render note(t.more, item.text, item.kind)}
      {/each}
    </aside>
  </div>
</div>

<style>
  aside {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .text {
    overflow-wrap: break-word;
  }
</style>
