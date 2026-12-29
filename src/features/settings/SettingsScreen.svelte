<script lang="ts">
  import type { ScreenProps } from '../../contracts/app.ts';
  import { pick } from '../../i18n/index.ts';
  import { BigTitle } from '../../ui/index.ts';
  import AiSection from './AiSection.svelte';
  import AppearanceSection from './AppearanceSection.svelte';
  import DataSection from './DataSection.svelte';
  import { messages } from './messages.ts';

  const { services }: ScreenProps = $props();
  const t = $derived(pick(messages));
  let revision = $state(0);
</script>

<div class="stack grow">
  <div class="title"><BigTitle>{t.title}</BigTitle></div>
  <div class="split sections">
    <AiSection {services} {revision} />
    <AppearanceSection {services} />
    <DataSection {services} ondeleted={() => revision++} />
  </div>
  <p class="about"><a href="/about">{t.about}</a></p>
</div>

<style>
  .title {
    padding: 16px 10px 8px;
  }

  .sections {
    flex: 0 1 auto;
    align-items: flex-start;
  }

  .about {
    padding: 0 10px;
  }

  .about a {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
  }
</style>
