// <head> içinde engelleyerek çalışır: ilk boyamadan önce data-theme ve lang kurulur.
// Kurallar src/app/theme.ts ve src/i18n/lang.ts ile aynıdır; testler ikisini karşılaştırır.
(function () {
  var saved = {};
  try {
    saved = JSON.parse(localStorage.getItem('pt.settings')) || {};
  } catch {
    // Depolama kapalı veya kayıt bozuk: varsayılanlar.
  }
  var theme = saved.theme;
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  var lang = new URLSearchParams(location.search).get('lang');
  if (lang !== 'tr' && lang !== 'en') lang = saved.uiLang;
  if (lang !== 'tr' && lang !== 'en') {
    var browser = (navigator.languages && navigator.languages[0]) || navigator.language || '';
    lang = /^tr/i.test(browser) ? 'tr' : 'en';
  }
  var root = document.documentElement;
  root.setAttribute('data-theme', theme);
  root.style.colorScheme = theme;
  root.lang = lang;
})();
