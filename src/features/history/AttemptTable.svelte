<script lang="ts">
  import { POINT_KINDS, type Task } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { HISTORY_WINDOW } from '../../contracts/limits.ts';
  import { formatDate, formatNumber, pick } from '../../i18n/index.ts';
  import { Button, Dialog, kindLabels, Notice, PartBox, SectionTitle, Sheet } from '../../ui/index.ts';
  import { recentDay } from './history.ts';
  import { messages } from './messages.ts';

  interface Props {
    attempts: readonly Attempt[];      // yeniden eskiye
    tasks: readonly Task[];
    ondelete: (id: string) => Promise<void>;
  }

  const { attempts, tasks, ondelete }: Props = $props();
  const t = $derived(pick(messages));
  const names = $derived(pick(kindLabels));

  let limit = $state(HISTORY_WINDOW);
  let target = $state.raw<{ id: string; title: string } | null>(null);
  let failed = $state(false);
  let deleting = false;
  let root = $state<HTMLElement>();

  const rows = $derived(attempts.slice(0, limit).map((attempt) => {
    const task = tasks.find((item) => item.id === attempt.taskId);
    const version = attempt.versions.at(-1);
    const marks = version?.marks ?? [];
    const asked = POINT_KINDS.filter((kind) => task?.points.some((p) => p.kind === kind));
    const parts = marks.length > 0 ? asked.map((kind) => ({ kind, said: marks.some((m) => m.kind === kind) })) : [];
    const id = encodeURIComponent(attempt.id);
    const day = recentDay(attempt.updatedAt, Date.now());
    return {
      attempt,
      title: task?.title[attempt.lang] ?? t.gone,
      lang: task ? attempt.lang : undefined,
      href: version ? `/attempt/${id}` : `/task/${encodeURIComponent(attempt.taskId)}?attempt=${id}`,
      parts,
      label: t.partsLabel({
        said: parts.filter((p) => p.said).map((p) => names[p.kind]).join(', '),
        missing: parts.filter((p) => !p.said).map((p) => names[p.kind]).join(', '),
      }),
      date: day ? t[day] : formatDate(attempt.updatedAt, { day: 'numeric', month: 'short', year: 'numeric' }),
    };
  }));

  async function confirm() {
    if (!target || deleting) return;
    deleting = true;
    failed = false;
    try {
      await ondelete(target.id);
      target = null;
      // Silinen satırın düğmesi kalktı; odak tablonun başlığına gider.
      requestAnimationFrame(() => {
        const heading = root?.querySelector('h2');
        if (!heading) return;
        heading.tabIndex = -1;
        heading.focus();
      });
    } catch (error) {
      console.error(error);
      failed = true;
      target = null;
    } finally {
      deleting = false;
    }
  }
</script>

<Sheet class="wide">
  <div class="inner" bind:this={root}>
    <SectionTitle>{t.attempts}</SectionTitle>
    {#if failed}<Notice tone="alarm" role="alert">{t.deleteFailed}</Notice>{/if}
    {#if attempts.length === 0}
      <p>{t.noAttempts}</p>
    {:else}
      <table>
        <thead>
          <tr>
            <th scope="col">{t.task}</th>
            <th scope="col">{t.parts}</th>
            <th scope="col" class="extra">{t.version}</th>
            <th scope="col" class="extra">{t.date}</th>
            <th scope="col"><span class="sr-only">{t.actions}</span></th>
          </tr>
        </thead>
        <tbody>
          {#each rows as row (row.attempt.id)}
            <tr>
              <th scope="row"><a href={row.href} lang={row.lang}>{row.title}</a></th>
              <td>
                {#if row.attempt.versions.length === 0}
                  <span class="muted">{t.draft}</span>
                {:else if row.parts.length === 0}
                  <span class="muted">{t.unmarked}</span>
                {:else}
                  <span class="dots" role="img" aria-label={row.label}>
                    {#each row.parts as part (part.kind)}<PartBox kind={part.kind} filled={part.said} />{/each}
                  </span>
                {/if}
              </td>
              <td class="extra number">{formatNumber(row.attempt.versions.length)}</td>
              <td class="extra date">{row.date}</td>
              <td class="end">
                <Button
                  variant="plain-alarm" size="sm"
                  onclick={() => (target = { id: row.attempt.id, title: row.title })}
                >{t.delete}<span class="sr-only">: {row.title}</span></Button>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if attempts.length > limit}
        <div><Button variant="quiet" onclick={() => (limit += HISTORY_WINDOW)}>{t.more}</Button></div>
      {/if}
    {/if}
  </div>
</Sheet>

<Dialog bind:open={() => target !== null, (open) => { if (!open) target = null; }} title={t.deleteTitle}>
  <p>{t.deleteBody({ title: target?.title ?? '' })}</p>
  <div class="row">
    <Button variant="danger" onclick={confirm}>{t.deleteConfirm}</Button>
    <Button variant="bare" onclick={() => (target = null)}>{t.cancel}</Button>
  </div>
</Dialog>

<style>
  .inner {
    display: flex;
    flex-direction: column;
    gap: var(--gap-sheet);
  }

  table {
    width: 100%;
    border-collapse: separate;
    border-spacing: 0;
  }

  th,
  td {
    padding: 8px 12px 8px 0;
    text-align: start;
    vertical-align: middle;
  }

  thead th {
    color: var(--muted);
    font-weight: 500;
  }

  tbody th,
  td {
    border-top: 1.5px solid var(--line);
  }

  tbody th {
    font-weight: 600;
    overflow-wrap: anywhere;
  }

  th a {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
  }

  .dots {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
  }

  .number {
    font-variant-numeric: tabular-nums;
  }

  .date {
    white-space: nowrap;
  }

  .end {
    width: 1%;
    padding-inline-end: 0;
    text-align: end;
  }

  @media (max-width: 700px) {
    .extra {
      display: none;
    }

    th,
    td {
      padding-inline-end: 8px;
    }

  }

  /* Telefonda parçalar tek satırda kalsın; en dar ekranda alta kayabilir. */
  @media (min-width: 360px) and (max-width: 700px) {
    .dots {
      min-width: 95px;
    }
  }
</style>
