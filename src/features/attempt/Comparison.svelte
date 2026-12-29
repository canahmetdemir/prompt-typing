<script lang="ts">
  import type { Task } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { markedText, missingKinds } from '../../domain/index.ts';
  import { formatNumber, pick, uiLang } from '../../i18n/index.ts';
  import {
    Band, BigTitle, Button, kindLabels, MarkedText, Notice, PartCell, SectionTitle, Sheet,
  } from '../../ui/index.ts';
  import { addedKinds, looseSentences, mostImportant, writingSummary } from './analysis.ts';
  import { headlines, messages } from './messages.ts';
  import { describeWriting } from './sentences.ts';

  interface Props { attempt: Attempt; task: Task | undefined; number: number }
  const { attempt, task, number }: Props = $props();

  const t = $derived(pick(messages));
  const names = $derived(pick(kindLabels));
  const lang = $derived(attempt.lang);
  const foreign = $derived(lang === uiLang() ? undefined : lang);
  const version = $derived(attempt.versions[number - 1]!);
  const previous = $derived(attempt.versions[number - 2]);
  const marked = $derived(version.marks.length > 0);
  const missing = $derived(task ? missingKinds(task.points, version.marks) : []);
  const top = $derived(mostImportant(missing));
  const complete = $derived(!!task && marked && top === null);
  const added = $derived(task ? addedKinds(task.points, previous, version.marks) : []);
  const writing = $derived(describeWriting(writingSummary(version, previous), uiLang()));
  const loose = $derived(task && marked ? looseSentences(version.text, version.marks, task.points) : []);

  const title = $derived(
    !task ? t.goneTitle : top ? pick(headlines)[top] : complete ? t.allSaid : t.neutral,
  );
  const body = $derived([
    !task ? '' : top ? t.basis({ name: names[top] }) : marked ? '' : t.neutralBody,
    added.length ? t.added({ names: added.map((k) => names[k]).join(', ') }) : '',
    writing,
  ].filter(Boolean).join(' '));

  const base = $derived(`/attempt/${encodeURIComponent(attempt.id)}`);
  const editHref = $derived(`/task/${encodeURIComponent(attempt.taskId)}?attempt=${encodeURIComponent(attempt.id)}`);
  const several = $derived(attempt.versions.length > 1);
</script>

<Band
  kind={top ?? (complete ? 'goal' : 'context')} art={task?.topic} artSize="md"
>
  <BigTitle size={complete ? 'hero' : 'xl'}>{title}</BigTitle>
  {#if body}<p class="summary">{body}</p>{/if}
  <div class="row">
    {#if !task}
      <Button variant="on-colour" href="/">{t.next}</Button>
    {:else if complete}
      <Button variant="on-colour" href="/">{t.next}</Button>
      {#if several}
        <Button variant="on-colour-quiet" href="{base}/run?v={number}">{t.run}</Button>
      {:else}
        <Button variant="on-colour-quiet" href="{base}/review?v={number}">{t.ask}</Button>
      {/if}
    {:else}
      {#if !marked}
        <Button variant="on-colour" href="{base}/mark?v={number}">{t.mark}</Button>
      {/if}
      <Button variant={marked ? 'on-colour' : 'on-colour-quiet'} href={editHref}>{t.edit}</Button>
      <Button variant="on-colour-quiet" href="{base}/review?v={number}">{t.ask}</Button>
      {#if several}
        <Button variant="on-colour-quiet" href="{base}/run?v={number}">{t.run}</Button>
      {/if}
    {/if}
  </div>
</Band>

{#if !task}
  <Notice tone="attention">{t.gone}</Notice>
{:else if task.rev !== attempt.taskRev}
  <Notice tone="attention">{t.changed}</Notice>
{/if}

<Sheet>
  {#if several}
    <nav class="row" aria-label={t.versions}>
      {#each attempt.versions as item, i (i)}
        <a href="{base}?v={i + 1}" aria-current={i + 1 === number ? 'page' : undefined} data-saved={item.savedAt}>
          {t.version({ n: formatNumber(i + 1) })}
        </a>
      {/each}
    </nav>
  {/if}

  {#if !task}
    <MarkedText text={version.text} marks={version.marks} lang={foreign} />
  {:else if !marked}
    <div class="compare full">
      <div class="compare-row">
        <div>
          <SectionTitle size="sm">{t.yours}</SectionTitle>
          <MarkedText text={version.text} marks={[]} lang={foreign} />
        </div>
        <div>
          <SectionTitle size="sm">{t.example}</SectionTitle>
          <MarkedText text={task.example[lang]} marks={task.exampleMarks[lang]} lang={foreign} />
        </div>
      </div>
    </div>
  {:else}
    <div class="compare">
      <div class="compare-head">
        <SectionTitle size="sm">{t.yours}</SectionTitle>
        <SectionTitle size="sm">{t.example}</SectionTitle>
      </div>
      {#each task.points as point (point.kind)}
        {const mine = $derived(markedText(version.text, version.marks, point.kind))}
        <div class="compare-row">
          <div class="side" role="group" aria-label={t.yours} lang={mine === null ? undefined : foreign}>
            {#if mine === null}
              <PartCell kind={point.kind} state="missing" href={editHref} />
            {:else}
              <PartCell kind={point.kind} text={mine} />
            {/if}
          </div>
          <div class="side" role="group" aria-label={t.example}>
            <PartCell
              kind={point.kind} example
              text={markedText(task.example[lang], task.exampleMarks[lang], point.kind) ?? ''}
            />
          </div>
        </div>
      {/each}
    </div>

    {#if loose.length}
      <div class="loose">
        <SectionTitle size="sm">{t.unmarked}</SectionTitle>
        <ul>
          {#each loose as sentence, i (i)}
            <li {lang}>{sentence}</li>
          {/each}
        </ul>
      </div>
    {/if}
  {/if}

  <div class="row between">
    <p class="muted">{task ? t.note : ''}</p>
    <div class="row">
      {#if task && marked}
        <Button variant="plain" href="{base}/mark?v={number}">{t.remark}</Button>
      {/if}
      {#if complete}
        <Button variant="plain" href={editHref}>{t.edit}</Button>
        {#if several}<Button variant="plain" href="{base}/review?v={number}">{t.ask}</Button>{/if}
      {:else if task}
        <Button variant="quiet" href="/">{t.next}</Button>
      {/if}
    </div>
  </div>
</Sheet>

<style>
  .summary {
    max-width: 52ch;
    font-size: var(--text-lead);
  }

  nav {
    justify-content: flex-end;
    gap: 8px;
  }

  nav a {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
    padding: 8px 16px;
    border-radius: var(--radius-control);
    background: var(--soft);
    font-weight: 600;
    text-decoration: none;
  }

  nav a[aria-current='page'] {
    background: var(--ink);
    color: var(--sheet);
  }

  /* Sütun başlıkları satırlardan sayfa boşluğu kadar ayrılır. */
  .compare-head {
    margin-bottom: calc(var(--gap-sheet) - 10px);
  }

  .side {
    display: grid;
    min-width: 0;
  }

  .full .compare-row {
    gap: var(--gap-sheet);
  }

  .full .compare-row > * {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: 0;
  }

  .loose {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .loose ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0;
    list-style: none;
  }

  .loose li {
    padding: 14px 22px;
    border-radius: var(--radius-cell);
    background: var(--soft);
    font-size: var(--text-cell);
    font-weight: 500;
    overflow-wrap: break-word;
  }
</style>
