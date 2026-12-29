<script lang="ts">
  import { onDestroy, untrack } from 'svelte';
  import type { ComposeTracker } from '../../contracts/compose.ts';
  import type { AppServices } from '../../contracts/app.ts';
  import type { Lang } from '../../contracts/base.ts';
  import type { Task } from '../../contracts/content.ts';
  import type { Attempt } from '../../contracts/data.ts';
  import { MAX_PROMPT_CHARS, MAX_VERSIONS } from '../../contracts/limits.ts';
  import { createComposeTracker, diffEdit } from '../../domain/index.ts';
  import { formatNumber, pick, uiLang } from '../../i18n/index.ts';
  import { Band, BigTitle, Button, Notice, PartTile, Sheet } from '../../ui/index.ts';
  import { countWords, finishAttempt } from './draft.ts';
  import { createKeeper, trackers, type KeeperState } from './keeper.ts';
  import { messages } from './messages.ts';

  interface Props {
    services: AppServices;
    task: Task;
    attempt: Attempt | null;
    lang: Lang;
    readFailed: boolean;
  }

  const { services, task, attempt, lang, readFailed }: Props = $props();
  const uid = $props.id();
  const t = $derived(pick(messages));
  const foreign = $derived(lang === uiLang() ? undefined : lang);
  const memoryOnly = $derived(services.storage.persistence === 'memory');
  const shortcut = /Mac|iP(hone|ad)/.test(navigator.userAgent) ? '⌘+Enter' : 'Ctrl+Enter';

  /** Adrese denemeyi ekler; yenileme ve geri dönüş aynı taslağı açar. */
  function pin(id: string): void {
    const url = new URL(location.href);
    url.searchParams.set('attempt', id);
    history.replaceState(history.state, '', url);
  }

  let status = $state.raw<KeeperState>({ stored: false, failed: false, dirty: false });
  let alive = true;

  const keeper = untrack(() => createKeeper({
    store: services.storage.store,
    attempt,
    create() {
      const now = Date.now();
      const fresh: Attempt = {
        id: crypto.randomUUID(), startedAt: now, updatedAt: now,
        taskId: task.id, taskRev: task.rev, lang, draft: null, versions: [],
      };
      pin(fresh.id);
      return fresh;
    },
    onstate(next) {
      status = next;
      if (alive) services.setBusy(next.dirty);
      else if (!next.dirty) services.setBusy(false);
    },
  }));
  untrack(() => {
    status = keeper.state();
    if (attempt) pin(attempt.id);
  });

  let text = $state(keeper.text);
  let versionCount = $state(untrack(() => attempt?.versions.length ?? 0));
  let finishing = $state(false);
  let finishFailed = $state(false);
  let tracker: ComposeTracker | null = null;

  const words = $derived(countWords(text));
  const over = $derived(text.length - MAX_PROMPT_CHARS);
  const lastText = $derived(versionCount > 0 ? keeper.attempt?.versions.at(-1)?.text : undefined);
  const blocked = $derived(
    text.trim() === '' ? t.blank
      : over > 0 ? t.tooLongShort
        : versionCount >= MAX_VERSIONS && text !== lastText ? t.maxVersions({ max: formatNumber(MAX_VERSIONS) })
          : undefined,
  );

  function field(node: HTMLTextAreaElement) {
    return untrack(() => {
      const id = keeper.attempt?.id;
      const kept = id === undefined ? undefined : trackers.get(id);
      tracker = kept && kept.text === node.value ? kept.tracker : createComposeTracker(performance.now());
      node.focus({ preventScroll: true });
      node.setSelectionRange(node.value.length, node.value.length);
      tracker.apply({ op: 'return', t: performance.now() });
      return () => {
        const current = keeper.attempt?.id;
        tracker?.apply({ op: 'leave', t: performance.now() });
        if (current !== undefined && tracker && !finishing) trackers.set(current, { tracker, text });
      };
    });
  }

  function oninput(event: Event & { currentTarget: HTMLTextAreaElement }) {
    const next = event.currentTarget.value;
    const type = (event as unknown as InputEvent).inputType ?? '';
    tracker?.apply({
      op: 'edit', t: performance.now(), ...diffEdit(text, next), pasted: /^insertFrom(Paste|Drop)/.test(type),
    });
    text = next;
    finishFailed = false;
    keeper.change(next);
  }

  async function finish() {
    if (finishing || blocked !== undefined) return;
    finishing = true;
    finishFailed = false;
    const stats = (tracker ?? createComposeTracker(performance.now())).stats(performance.now());
    const written = text;
    try {
      const record = await keeper.finish((current) => finishAttempt(current, written, stats, Date.now()));
      trackers.delete(record.id);
      services.setBusy(false);
      if (!alive) return;
      pin(record.id);
      services.navigate(`/attempt/${record.id}/mark?v=${record.versions.length}`);
    } catch (error) {
      console.error(error);
      finishing = false;
      finishFailed = true;
    }
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || event.isComposing) return;
    event.preventDefault();
    void finish();
  }

  function leave() {
    tracker?.apply({ op: 'leave', t: performance.now() });
    keeper.flush();
  }

  async function comeBack() {
    const id = keeper.attempt?.id;
    if (id === undefined) return;
    try {
      const fresh = await services.storage.store.getAttempt(id);
      if (!alive || !fresh) return;
      keeper.refresh(fresh);
      text = keeper.text;
      versionCount = fresh.versions.length;
    } catch (error) {
      console.error(error);
    }
  }

  function onvisibility() {
    if (document.visibilityState === 'hidden') return leave();
    if (document.activeElement?.id === `${uid}-text`) tracker?.apply({ op: 'return', t: performance.now() });
    void comeBack();
  }

  // Depoya geçmemiş (veya yalnızca sekmede duran) yazı varken kapatma uyarısı.
  function onbeforeunload(event: BeforeUnloadEvent) {
    if (keeper.attempt && text.trim() && (status.failed || memoryOnly)) event.preventDefault();
  }

  onDestroy(() => {
    alive = false;
    keeper.flush();
    if (!keeper.state().dirty) services.setBusy(false);
  });
</script>

<svelte:window onpagehide={leave} onfocus={comeBack} {onbeforeunload} />
<svelte:document onvisibilitychange={onvisibility} />

<Band topic={task.topic} art={task.topic} artSize="sm" layout="compact">
  <BigTitle size="md"><span lang={foreign}>{task.title[lang]}</span></BigTitle>
  <p class="situation" id="{uid}-situation" {lang}>{task.situation[lang]}</p>
</Band>

{#if readFailed}
  <Notice tone="attention">{t.readFailed}</Notice>
{/if}

<div class="split">
  <Sheet class="wide">
    <label for="{uid}-text">{t.label}</label>
    <textarea
      id="{uid}-text" class="writing" rows="6" {lang} value={text} readonly={finishing}
      aria-describedby="{uid}-situation" aria-invalid={over > 0 || undefined} aria-keyshortcuts="Control+Enter Meta+Enter"
      {oninput} {onkeydown} {@attach field}
      onblur={() => tracker?.apply({ op: 'leave', t: performance.now() })}
      onfocus={() => tracker?.apply({ op: 'return', t: performance.now() })}
    ></textarea>

    {#if over > 0}
      <p class="alarm" role="alert">
        {t.tooLong({ max: formatNumber(MAX_PROMPT_CHARS), over: formatNumber(over) })}
      </p>
    {/if}
    {#if status.failed}
      <p class="alarm" role="alert">{finishFailed ? t.finishFailed : t.saveFailed}</p>
    {/if}

    <div class="row between">
      <span class="muted">
        {t.words({ n: formatNumber(words), one: words === 1 })}{#if status.stored},
          {memoryOnly ? t.savedTab : t.saved}{/if}
      </span>
      <div class="row finish">
        <span class="muted keys">{t.shortcut({ keys: shortcut })}</span>
        <Button disabled={blocked !== undefined} reason={blocked} busy={finishing} onclick={finish}>{t.finish}</Button>
      </div>
    </div>
  </Sheet>

  <ul class="tiles narrow" aria-label={t.parts}>
    {#each task.points as point (point.kind)}
      <PartTile kind={point.kind} hint={point.hint[lang]} lang={foreign} />
    {/each}
  </ul>
</div>

<style>
  .situation {
    max-width: 62ch;
    font-size: 18px;
  }

  label {
    color: var(--muted);
    font-weight: 600;
  }

  .alarm {
    color: var(--alarm);
    font-weight: 600;
  }

  .finish {
    gap: 16px;
  }

  .keys {
    font-size: 14px;
  }

  @media (hover: none), (max-width: 700px) {
    .keys {
      display: none;
    }
  }
</style>
