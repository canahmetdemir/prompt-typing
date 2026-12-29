<script lang="ts">
  import { pick } from '../i18n/index.ts';
  import { Band, BigTitle, Button } from '../ui/index.ts';
  import { messages } from './messages.ts';

  const { reason }: { reason: 'render' | 'load' | 'not-found' } = $props();
  const t = $derived(pick(messages));
</script>

{#if reason === 'not-found'}
  <Band kind="context" art="learn" artSize="lg" layout="hero" fill>
    <BigTitle>{t.notFoundTitle}</BigTitle>
    <p class="lead">{t.notFoundBody}</p>
    <Button variant="on-colour" href="/">{t.backHome}</Button>
  </Band>
{:else}
  <div class="stack grow" role="alert">
    <Band kind="result" layout="hero" fill>
      <BigTitle size="lg">{t.errorTitle}</BigTitle>
      <p class="lead">{reason === 'load' ? t.loadBody : t.errorBody}</p>
      <div class="row">
        <Button variant="on-colour" onclick={() => location.reload()}>{t.reloadPage}</Button>
        <Button variant="on-colour-quiet" href="/">{t.backHome}</Button>
      </div>
    </Band>
  </div>
{/if}
