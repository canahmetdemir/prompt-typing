<script lang="ts">
  import type { Attachment } from 'svelte/attachments';
  import type { AppServices } from '../contracts/app.ts';
  import HomeScreen from '../features/home/index.ts';
  import { pick, setLang, uiLang } from '../i18n/index.ts';
  import ErrorState from './ErrorState.svelte';
  import { focusHeading } from './focus.ts';
  import { messages } from './messages.ts';
  import { updateNoticeVisible } from './notice.ts';
  import { acceptUpdate, reportChunkFailure, updateState } from './pwa.svelte.ts';
  import { href, routeKey, type RouteName } from './route.ts';
  import { route } from './router.svelte.ts';
  import { lazyScreens } from './screens.ts';
  import { currentSettings, isBusy } from './services.svelte.ts';
  import { resolveTheme } from './theme.ts';

  const { ready }: { ready: Promise<AppServices> } = $props();

  const NAV = [['history', '/history'], ['settings', '/settings'], ['about', '/about']] as const;

  const t = $derived(pick(messages));
  const active = $derived(route());
  const key = $derived(routeKey(active));
  const notice = $derived(updateNoticeVisible({ ...updateState(), busy: isBusy() }));

  let services = $state.raw<AppServices | null>(null);
  $effect(() => {
    void ready.then((value) => (services = value));
  });

  const dark = window.matchMedia('(prefers-color-scheme: dark)');
  let prefersDark = $state(dark.matches);
  $effect(() => {
    const onChange = () => (prefersDark = dark.matches);
    dark.addEventListener('change', onChange);
    return () => dark.removeEventListener('change', onChange);
  });

  $effect(() => {
    const theme = resolveTheme(currentSettings().theme, prefersDark);
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
  });

  const TITLES: Record<RouteName, () => string> = {
    home: () => '',
    warmup: () => t.warmup,
    task: () => t.task,
    attempt: () => t.attempt,
    history: () => t.history,
    settings: () => t.settings,
    about: () => t.about,
    'not-found': () => t.notFoundTitle,
  };

  $effect(() => {
    document.documentElement.lang = uiLang();
    const page = TITLES[active.name]();
    document.title = page ? `${page} · Prompt Typing` : 'Prompt Typing';
  });

  // İlk açılışta odak taşınmaz.
  let firstScreen = true;
  const manageFocus: Attachment = (node) => {
    if (firstScreen) {
      firstScreen = false;
      return;
    }
    return focusHeading(node);
  };

  function load(name: keyof typeof lazyScreens) {
    return lazyScreens[name]().catch((error: unknown) => {
      console.error(error);
      reportChunkFailure();
      throw error;
    });
  }

  function skipToContent(event: MouseEvent) {
    event.preventDefault();
    document.getElementById('content')?.focus();
  }

  const link = (path: string) => {
    // `key` okunur ki adres değişince bağlantılar yenilensin.
    void key;
    void uiLang();
    return href(path, location.search);
  };
</script>

<div class="shell" data-busy={isBusy() || undefined}>
  <a class="skip" href="#content" onclick={skipToContent}>{t.skip}</a>
  <header>
    <a href={link('/')} translate="no" aria-current={active.name === 'home' ? 'page' : undefined}>Prompt Typing</a>
    <nav aria-label={t.nav}>
      <ul>
        {#each NAV as [name, path] (name)}
          <li><a href={link(path)} aria-current={active.name === name ? 'page' : undefined}>{t[name]}</a></li>
        {/each}
      </ul>
    </nav>
    <button type="button" lang={uiLang() === 'tr' ? 'en' : 'tr'} onclick={() => setLang(uiLang() === 'tr' ? 'en' : 'tr')}>
      {t.switchLang}
    </button>
  </header>

  <div class="notices" role="status">
    {#if services?.storage.persistence === 'memory'}
      <p>{services.storage.reason === 'newer-version' ? t.newerVersion : t.memoryOnly}</p>
    {/if}
    {#if notice}
      <p>{t.updateReady} <button type="button" onclick={acceptUpdate}>{t.reload}</button></p>
    {/if}
  </div>

  <main id="content" tabindex="-1">
    {#if services}
      {#key key}
        <div {@attach manageFocus}>
          <svelte:boundary onerror={(error) => console.error(error)}>
            {#if active.name === 'home'}
              <HomeScreen {services} params={active.params} />
            {:else if active.name === 'not-found'}
              <h1>{t.notFoundTitle}</h1>
              <p>{t.notFoundBody}</p>
              <p><a href={link('/')}>{t.backHome}</a></p>
            {:else}
              {#await load(active.name)}
                <p>{t.loading}</p>
              {:then module}
                <module.default {services} params={active.params} />
              {:catch}
                <ErrorState reason="load" />
              {/await}
            {/if}
            {#snippet failed()}
              <ErrorState reason="render" />
            {/snippet}
          </svelte:boundary>
        </div>
      {/key}
    {:else}
      <p>{t.loading}</p>
    {/if}
  </main>
</div>

<style>
  .shell {
    max-width: var(--measure, 70rem);
    margin-inline: auto;
    padding: var(--space-4, 1rem);
    font-family: var(--font-ui, system-ui, sans-serif);
  }

  header,
  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4, 1rem);
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  header button {
    margin-inline-start: auto;
  }

  a[aria-current='page'] {
    text-decoration-thickness: 0.2em;
  }

  .skip {
    position: absolute;
    inset-inline-start: -999rem;
  }

  .skip:focus {
    position: static;
  }

  :global(body) {
    margin: 0;
    background: var(--color-bg, Canvas);
    color: var(--color-text, CanvasText);
  }

  :global(:focus-visible) {
    outline: 2px solid var(--color-focus, Highlight);
    outline-offset: 2px;
  }
</style>
