<script lang="ts">
  import { onMount } from 'svelte';
  import { PROVIDERS } from '../../ai/index.ts';
  import { loadRelayStatus, relayOn } from '../../connect/index.ts';
  import type { ScreenProps } from '../../contracts/app.ts';
  import { pick } from '../../i18n/index.ts';
  import { Band, BigTitle, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  const _props: ScreenProps = $props();
  const t = $derived(pick(messages));
  const nvidia = $derived(relayOn() === true);
  onMount(() => void loadRelayStatus());

  const REPO = 'https://github.com/canahmetdemir/prompt-typing';

  const FONTS = [
    { name: 'Bricolage Grotesque', file: 'bricolage-grotesque-OFL.txt' },
    { name: 'Schibsted Grotesk', file: 'schibsted-grotesk-OFL.txt' },
  ];
</script>

<div class="stack grow">
  <Band topic="plan" art="plan">
    <BigTitle>{t.title}</BigTitle>
    <p class="lead">{t.lead}</p>
  </Band>

  <div class="cards">
    {#each [[t.keyTitle, t.keyBody], [t.scoreTitle, t.scoreBody], [t.warmupTitle, t.warmupBody], [t.flowTitle, t.flowBody]] as [title, body] (title)}
      <Sheet>
        <div class="card"><SectionTitle>{title}</SectionTitle><p>{body}</p></div>
      </Sheet>
    {/each}

    <Sheet>
      <div class="card">
        <SectionTitle>{t.dataTitle}</SectionTitle>
        <ul>
          <li>{t.dataStays}</li>
          <li>{t.dataReview}</li>
          <li>{t.dataRun}</li>
          {#if relayOn() !== null}
            <li>
              {#if nvidia}
                {t.relayOn}
              {:else}
                {t.relayOff} <a class="inline" href="{REPO}#readme" target="_blank" rel="noopener noreferrer">{t.relayRepo}</a>
              {/if}
            </li>
          {/if}
          <li>{t.dataKey}</li>
        </ul>
      </div>
    </Sheet>

    <Sheet>
      <div class="card">
        <SectionTitle>{t.providersTitle}</SectionTitle>
        <p>{t.providersBody({ nvidia })}</p>
        <ul class="links">
          {#each PROVIDERS as provider (provider.id)}
            {#if provider.keyUrl && (!provider.relayed || nvidia)}
              <li><a href={provider.keyUrl} target="_blank" rel="noopener noreferrer">{provider.name}: {t.keys}</a></li>
            {/if}
          {/each}
        </ul>
        <p>{t.openai}</p>
      </div>
    </Sheet>

    <Sheet>
      <div class="card">
        <SectionTitle>{t.licenceTitle}</SectionTitle>
        <p>{t.code}</p>
        <p>{t.fonts}</p>
        <ul class="links">
          {#each FONTS as font (font.file)}
            <!-- download: service worker bu yolu uygulama sayfasıyla yanıtlamasın. -->
            <li><a href="/licenses/{font.file}" download>{t.download(font)}</a></li>
          {/each}
          <li>
            <a href={REPO} target="_blank" rel="noopener noreferrer">{t.source}</a>
          </li>
        </ul>
      </div>
    </Sheet>
  </div>
</div>

<style>
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 560px), 1fr));
    gap: var(--gap-page);
  }

  .cards > :global(:last-child:nth-child(odd)) {
    grid-column: 1 / -1;
  }

  .card {
    display: flex;
    flex-direction: column;
    gap: 12px;
    font-size: 18px;
    overflow-wrap: break-word;
  }

  ul {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-inline-start: 20px;
  }

  .links {
    gap: 0;
    padding: 0;
    list-style: none;
  }

  a {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
  }

  /* Cümle içindeki bağlantı satır yüksekliğini bozmaz. */
  a.inline {
    display: inline;
    min-height: 0;
  }
</style>
