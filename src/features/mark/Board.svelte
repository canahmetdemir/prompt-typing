<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { AppServices } from '../../contracts/app.ts';
  import type { PointKind, Task, TextMark } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { kindsAt, splitSentences, toggleMark, type SentenceRange } from '../../domain/index.ts';
  import { pick, uiLang } from '../../i18n/index.ts';
  import {
    BigTitle, Button, kindLabels, Notice, PartPicker, SentenceButton, Sheet,
  } from '../../ui/index.ts';
  import { messages } from './messages.ts';
  import { askedKinds, unmarkedKinds } from './version.ts';

  interface Props { services: AppServices; attempt: Attempt; task: Task | undefined; number: number }
  const { services, attempt, task, number }: Props = $props();
  const t = $derived(pick(messages));
  const names = $derived(pick(kindLabels));

  let current = $state.raw(untrack(() => attempt));
  const version = $derived(current.versions[number - 1]!);
  const kinds = $derived(askedKinds(task));
  const sentences = $derived(splitSentences(version.text));
  const left = $derived(unmarkedKinds(kinds, version.marks));
  const hint = $derived(
    version.marks.length === 0 ? t.none
      : left.length === 0 ? t.allSet
        : left.length === 1 ? t.oneLeft({ name: names[left[0]!] })
          : t.manyLeft({ names: left.map((k) => names[k]).join(', ') }),
  );
  const foreign = $derived(current.lang === uiLang() ? undefined : current.lang);

  let selected = $state<PointKind>(untrack(() => unmarkedKinds(kinds, version.marks)[0] ?? kinds[0]!));
  let failed = $state(false);
  let writes = 0;
  let pending = 0;

  // Her değişiklik beklemeden yazılır; depo çağrı sırasını korur, sonraki ekran güncel kaydı okur.
  function save() {
    const write = ++writes;
    pending++;
    services.setBusy(true);
    services.storage.store.saveAttempt(current).then(
      () => {
        if (write === writes) failed = false;
      },
      (error: unknown) => {
        console.error(error);
        if (write === writes) failed = true;
      },
    ).finally(() => {
      if (--pending === 0) services.setBusy(false);
    });
  }

  function withMarks(record: Attempt, marks: readonly TextMark[]): Attempt {
    const versions = record.versions.map((v, i) => (i === number - 1 ? { ...v, marks } : v));
    return { ...record, versions, updatedAt: Date.now() };
  }

  function toggle(range: SentenceRange) {
    current = withMarks(current, toggleMark(version.marks, range, selected));
    save();
  }

  /** Başka sekmede değişen kayıt ezilmesin diye sekmeye dönünce yeniden okunur. */
  async function comeBack() {
    if (document.visibilityState === 'hidden' || pending > 0 || failed) return;
    const seen = writes;
    try {
      const fresh = await services.storage.store.getAttempt(current.id);
      if (seen === writes && fresh?.versions[number - 1]) current = fresh;
    } catch (error) {
      console.error(error);
    }
  }

  onDestroy(() => {
    if (pending === 0) services.setBusy(false);
  });
</script>

<svelte:window onfocus={comeBack} />
<svelte:document onvisibilitychange={comeBack} />

<Sheet class="grow">
  <div class="head">
    <BigTitle size="md">{t.title}</BigTitle>
    <p class="muted lead">{t.lead}</p>
  </div>

  {#if !task}
    <Notice tone="attention">{t.goneTask}</Notice>
  {/if}

  <PartPicker {kinds} bind:value={selected} label={t.parts} />

  <ol aria-label={t.sentences}>
    {#each sentences as range (range.start)}
      <li>
        <SentenceButton
          text={version.text.slice(range.start, range.end)} lang={foreign} {selected}
          kinds={kindsAt(version.marks, range)}
          onclick={() => toggle(range)}
        />
      </li>
    {/each}
  </ol>

  {#if failed}
    <Notice tone="alarm" role="alert">
      {t.saveFailed}
      {#snippet actions()}
        <Button variant="quiet" size="sm" onclick={save}>{t.retry}</Button>
      {/snippet}
    </Notice>
  {/if}

  <div class="row between push-end foot">
    <p class="muted hint" role="status">{hint}</p>
    <Button href="/attempt/{current.id}?v={number}">{t.compare}</Button>
  </div>
</Sheet>

<style>
  .head {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  ol {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    margin-top: 10px;
    padding: 0;
    list-style: none;
  }

  li {
    max-width: 100%;
  }

  .foot {
    padding-top: 14px;
  }

  .hint {
    flex: 1 1 260px;
  }
</style>
