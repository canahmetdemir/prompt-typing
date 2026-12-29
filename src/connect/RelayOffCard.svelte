<!-- Kayıtlı NVIDIA bağlantısı, geçidi kapalı bir sunucuda: istek gönderilmez. -->
<script lang="ts">
  import { pick } from '../i18n/index.ts';
  import { Button } from '../ui/index.ts';
  import AiCard from './AiCard.svelte';
  import { messages } from './messages.ts';

  interface Props {
    level?: 1 | 2;
    copy?: { label: string; text: () => string };
    onchoose: () => void;
    onforget: () => void;
  }

  const { level = 2, copy, onchoose, onforget }: Props = $props();
  const t = $derived(pick(messages));
</script>

<AiCard {level} title={t.relayOffTitle} body={t.relayOffBody} {copy}>
  {#snippet actions()}
    <Button onclick={onchoose}>{t.chooseOther}</Button>
    <Button variant="plain" onclick={onforget}>{t.forgetKey}</Button>
  {/snippet}
</AiCard>
