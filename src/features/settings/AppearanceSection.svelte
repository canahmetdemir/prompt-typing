<script lang="ts">
  import type { AppServices } from '../../contracts/app.ts';
  import type { Settings } from '../../contracts/data.ts';
  import { pick, setLang, uiLang, type UiLang } from '../../i18n/index.ts';
  import { RadioGroup, SectionTitle, Sheet } from '../../ui/index.ts';
  import { messages } from './messages.ts';

  const { services }: { services: AppServices } = $props();
  const t = $derived(pick(messages));
  const settings = $derived(services.settings.current);

  const languages = [
    { value: 'tr', label: 'Türkçe', lang: 'tr' },
    { value: 'en', label: 'English', lang: 'en' },
  ] as const;
</script>

<Sheet class="narrow">
  <SectionTitle>{t.appearance}</SectionTitle>
  <RadioGroup
    legend={t.uiLang} options={languages}
    bind:value={() => uiLang(), (lang: UiLang) => setLang(lang)}
  />
  <RadioGroup
    legend={t.textLang} options={[{ value: 'same', label: t.sameLang }, ...languages]}
    bind:value={
      () => settings.textLang ?? 'same',
      (value) => services.settings.update({ textLang: value === 'same' ? null : value })
    }
  />
  <RadioGroup
    legend={t.theme}
    options={[{ value: 'system', label: t.system }, { value: 'light', label: t.light }, { value: 'dark', label: t.dark }]}
    bind:value={() => settings.theme, (theme: Settings['theme']) => services.settings.update({ theme })}
  />
  <RadioGroup
    legend={t.warmup}
    options={[{ value: 'show', label: t.warmupShow }, { value: 'skip', label: t.warmupSkip }]}
    bind:value={
      () => (settings.skipWarmup ? 'skip' : 'show'),
      (value) => services.settings.update({ skipWarmup: value === 'skip' })
    }
  />
</Sheet>
