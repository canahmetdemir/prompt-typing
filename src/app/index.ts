import { mount } from 'svelte';
import '../ui/index.ts';
import App from './App.svelte';
import { startPwa } from './pwa.svelte.ts';
import { startRouter } from './router.svelte.ts';
import { createServices, initSettings, setBusy } from './services.svelte.ts';

const target = document.getElementById('app');
if (!target) throw new Error('#app element is missing from index.html');

initSettings();
// Ekran değişirken önceki ekranın "meşgul" durumu kalmaz.
startRouter(() => setBusy(false));
startPwa();

mount(App, { target, props: { ready: createServices() } });
