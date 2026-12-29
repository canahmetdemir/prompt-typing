<script lang="ts">
  import { pick } from '../i18n/index.ts';
  import { messages } from './messages.ts';

  const { reason }: { reason: 'render' | 'load' } = $props();
  const t = $derived(pick(messages));
</script>

<div role="alert">
  <h1>{t.errorTitle}</h1>
  <p>{reason === 'load' ? t.loadBody : t.errorBody}</p>
  <p><button type="button" onclick={() => location.reload()}>{t.reload}</button></p>
  <p><a href="/">{t.backHome}</a></p>
</div>
