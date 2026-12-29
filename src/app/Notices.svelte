<script lang="ts">
  import type { AppServices } from '../contracts/app.ts';
  import { pick } from '../i18n/index.ts';
  import { Button, Notice, saveFile } from '../ui/index.ts';
  import { messages } from './messages.ts';

  interface Props {
    services: AppServices | null;
    update: boolean;
    drafting: boolean;
    onreload: () => void;
  }

  const { services, update, drafting, onreload }: Props = $props();
  const t = $derived(pick(messages));
  const storage = $derived(services?.storage);
  const newer = $derived(storage?.reason === 'newer-version');
  let failed = $state(false);

  async function exportData() {
    if (!services) return;
    failed = false;
    try {
      const file = await services.storage.store.exportAll(services.settings.current);
      saveFile(`prompt-typing-${file.exportedAt.slice(0, 10)}.json`, JSON.stringify(file));
    } catch (error) {
      console.error(error);
      failed = true;
    }
  }
</script>

<div class="stack" role="status">
  {#if storage?.persistence === 'memory'}
    <Notice tone="attention">
      <strong>{newer ? t.newerTitle : t.memoryTitle}</strong>
      {newer ? t.newerBody : t.memoryBody}
      {#if failed}{t.exportFailed}{/if}
      {#snippet actions()}
        <Button variant="on-colour" size="sm" onclick={exportData}>{t.exportData}</Button>
      {/snippet}
    </Notice>
  {/if}
  {#if update}
    <Notice>
      <strong>{t.updateTitle}</strong>
      {#if drafting}{t.draftSaved}{/if}
      {#snippet actions()}
        <Button size="sm" onclick={onreload}>{t.reload}</Button>
      {/snippet}
    </Notice>
  {/if}
</div>

<style>
  /* Boşken yer kaplamaz ama canlı bölge olarak erişilebilir kalır. */
  div:not(:has(:global(*))) {
    position: absolute;
  }
</style>
