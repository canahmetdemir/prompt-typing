<script lang="ts">
  import type { Attachment } from 'svelte/attachments';
  import type { AppServices } from '../contracts/app.ts';
  import HomeScreen from '../features/home/index.ts';
  import { pick, uiLang } from '../i18n/index.ts';
  import { Loading, StepBar } from '../ui/index.ts';
  import ErrorState from './ErrorState.svelte';
  import { focusHeading } from './focus.ts';
  import { messages } from './messages.ts';
  import Notices from './Notices.svelte';
  import { updateNoticeVisible } from './notice.ts';
  import { acceptUpdate, reportChunkFailure, updateState } from './pwa.svelte.ts';
  import { routeKey, stepOf, type RouteName } from './route.ts';
  import { route } from './router.svelte.ts';
  import { lazyScreens } from './screens.ts';
  import { currentSettings, isBusy } from './services.svelte.ts';
  import { resolveTheme, THEME_COLORS } from './theme.ts';

  const { ready }: { ready: Promise<AppServices> } = $props();

  const NAV = [['history', '/history'], ['settings', '/settings']] as const;

  const t = $derived(pick(messages));
  const active = $derived(route());
  const key = $derived(routeKey(active));
  const step = $derived(stepOf(active));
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
    for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
      meta.setAttribute('content', THEME_COLORS[theme]);
    }
  });

  const TITLES: Record<RouteName, () => string> = {
    home: () => '',
    warmup: () => t.warmup,
    task: () => t.task,
    mark: () => t.mark,
    attempt: () => t.attempt,
    review: () => t.review,
    run: () => t.run,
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
</script>

<div class="shell" data-busy={isBusy() || undefined}>
  <a class="skip" href="#content" onclick={skipToContent}>{t.skip}</a>
  <header>
    <a class="wordmark" href="/" translate="no" aria-current={active.name === 'home' ? 'page' : undefined}>Prompt Typing</a>
    {#if step}
      <div class="steps"><StepBar current={step.current} hrefs={step.hrefs} /></div>
    {/if}
    <nav aria-label={t.nav}>
      {#each NAV as [name, path] (name)}
        <a href={path} aria-current={active.name === name ? 'page' : undefined}>{t[name]}</a>
      {/each}
    </nav>
  </header>

  <Notices
    {services} update={notice} drafting={active.name === 'task'} onreload={acceptUpdate}
  />

  <main id="content" tabindex="-1">
    {#if services}
      {#key key}
        <div class="stack grow" {@attach manageFocus}>
          <svelte:boundary onerror={(error) => console.error(error)}>
            {#if active.name === 'home'}
              <HomeScreen {services} params={active.params} />
            {:else if active.name === 'not-found'}
              <ErrorState reason="not-found" />
            {:else}
              {#await load(active.name)}
                <Loading />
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
      <Loading />
    {/if}
  </main>
</div>

<style>
  .shell {
    display: flex;
    flex-direction: column;
    gap: var(--gap-page);
    max-width: var(--page-max);
    min-height: 100vh;
    min-height: 100dvh;
    margin-inline: auto;
    padding:
      max(var(--pad-page), env(safe-area-inset-top))
      max(var(--pad-page), env(safe-area-inset-right))
      max(var(--pad-page), env(safe-area-inset-bottom))
      max(var(--pad-page), env(safe-area-inset-left));
  }

  /* Kenar sütunlar eşit: adım çubuğu sayfanın ortasında kalır. */
  header {
    display: grid;
    grid-template-columns: 1fr auto 1fr;
    grid-template-areas: 'mark steps nav';
    align-items: center;
    gap: 4px 24px;
    padding: 0 clamp(4px, 1vw, 14px);
  }

  header a {
    display: inline-flex;
    align-items: center;
    min-height: var(--control-height);
    text-decoration: none;
  }

  .wordmark {
    grid-area: mark;
    justify-self: start;
    font-family: var(--font-display);
    font-size: 23px;
    font-weight: 800;
    letter-spacing: -0.02em;
  }

  .steps {
    grid-area: steps;
  }

  nav {
    grid-area: nav;
    display: flex;
    justify-content: flex-end;
    gap: 20px;
    font-weight: 600;
  }

  nav a:hover,
  nav a[aria-current='page'] {
    text-decoration: underline;
    text-decoration-thickness: 3px;
    text-underline-offset: 6px;
  }

  main {
    display: flex;
    flex: 1;
    flex-direction: column;
  }

  .skip {
    position: absolute;
    inset-inline-start: -999rem;
  }

  .skip:focus {
    position: static;
    align-self: flex-start;
    padding: 10px 16px;
  }

  @media (max-width: 700px) {
    header {
      grid-template-columns: auto auto;
      grid-template-areas: 'mark nav' 'steps steps';
      justify-content: space-between;
    }

    nav {
      gap: 16px;
    }
  }
</style>
