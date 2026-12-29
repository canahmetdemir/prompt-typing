<script lang="ts">
  import type { AppServices } from '../../contracts/app.ts';
  import type { StoreErrorCode } from '../../contracts/store.ts';
  import { formatNumber, pick } from '../../i18n/index.ts';
  import { defaultSettings } from '../../storage/index.ts';
  import { Button, Dialog, Notice, saveFile, SectionTitle, Sheet } from '../../ui/index.ts';
  import { readExport, storeErrorCode } from './data.ts';
  import { messages, storeErrors } from './messages.ts';

  const { services, ondeleted }: { services: AppServices; ondeleted: () => void } = $props();
  const t = $derived(pick(messages));

  type Report =
    | { type: 'exported' | 'deleted' }
    | { type: 'imported'; added: number; skipped: number }
    | { type: 'failed'; code: StoreErrorCode }
    | { type: 'delete-failed' };

  let report = $state.raw<Report | null>(null);
  let working = $state(false);
  let confirming = $state(false);
  let counts = $state.raw<{ attempts: number; warmups: number } | null>(null);
  let picker = $state<HTMLInputElement>();

  async function attempt(action: () => Promise<Report>) {
    if (working) return;
    working = true;
    report = null;
    try {
      report = await action();
    } catch (error) {
      console.error(error);
      report = { type: 'failed', code: storeErrorCode(error) };
    } finally {
      working = false;
    }
  }

  const exportData = () => attempt(async () => {
    const file = await services.storage.store.exportAll(services.settings.current);
    saveFile(`prompt-typing-${file.exportedAt.slice(0, 10)}.json`, JSON.stringify(file));
    return { type: 'exported' };
  });

  function importData() {
    const file = picker?.files?.[0];
    if (!file) return;
    void attempt(async () => {
      const result = await services.storage.store.importAll(await readExport(file));
      return { type: 'imported', ...result };
    });
    // Aynı dosya yeniden seçilebilsin.
    picker!.value = '';
  }

  async function ask() {
    confirming = true;
    counts = null;
    try {
      const { store } = services.storage;
      const [attempts, warmups] = await Promise.all([store.listAttempts(), store.listWarmups()]);
      counts = { attempts: attempts.length, warmups: warmups.length };
    } catch (error) {
      // Sayılar olmadan da silinebilir.
      console.error(error);
    }
  }

  async function deleteAll() {
    if (working) return;
    working = true;
    try {
      await services.storage.store.clear();
      services.keys.forgetAll();
      services.settings.update(defaultSettings());
      ondeleted();
      report = { type: 'deleted' };
    } catch (error) {
      console.error(error);
      report = { type: 'delete-failed' };
    } finally {
      working = false;
      confirming = false;
    }
  }
</script>

<Sheet class="full">
  <SectionTitle>{t.data}</SectionTitle>
  <p class="muted body">{t.dataBody}</p>
  <div class="row">
    <Button variant="quiet" onclick={exportData}>{t.export}</Button>
    <Button variant="quiet" onclick={() => picker?.click()}>{t.import}</Button>
    <Button variant="plain-alarm" onclick={ask}>{t.deleteAll}</Button>
    <input
      bind:this={picker} type="file" accept="application/json,.json" hidden
      aria-label={t.importFile} onchange={importData}
    />
  </div>
  <div role="status">
    {#if report?.type === 'exported'}<p>{t.exported}</p>
    {:else if report?.type === 'deleted'}<p>{t.deleted}</p>
    {:else if report?.type === 'imported'}
      <p>{t.imported({ added: formatNumber(report.added), skipped: formatNumber(report.skipped) })}</p>
    {/if}
  </div>
  {#if report?.type === 'failed'}
    <Notice tone="alarm" role="alert">{pick(storeErrors)[report.code]}</Notice>
  {:else if report?.type === 'delete-failed'}
    <Notice tone="alarm" role="alert">{t.deleteFailed}</Notice>
  {/if}
  <p class="muted">{t.noKeyInFile}</p>
</Sheet>

<Dialog bind:open={confirming} title={t.deleteTitle}>
  <p>{t.deleteBody}</p>
  {#if counts}
    <p>{t.deleteCounts({ attempts: formatNumber(counts.attempts), warmups: formatNumber(counts.warmups) })}</p>
  {/if}
  <div class="row">
    <Button variant="danger" onclick={deleteAll}>{t.deleteConfirm}</Button>
    <Button variant="quiet" onclick={exportData}>{t.exportFirst}</Button>
    <Button variant="bare" onclick={() => (confirming = false)}>{t.cancel}</Button>
  </div>
  <p role="status">{report?.type === 'exported' ? t.exported : ''}</p>
  {#if report?.type === 'failed'}<p role="alert">{pick(storeErrors)[report.code]}</p>{/if}
</Dialog>

<style>
  .body {
    max-width: 60ch;
  }

  :global(.sheet.full) {
    flex: 1 1 100%;
  }

  div[role='status']:empty {
    position: absolute;
  }
</style>
