// Stars — the language of the game: Polish or English. Loaded first, before anything draws or reads a text.
// Every text sits in the code in both languages: tr('polski', 'English') in scripts, and in index.html a pair
// <span lang="pl">…</span><span lang="en">…</span>, of which only one stays on the page.
(() => {
  'use strict';

  // The player's choice (the button in the menu) or, before the first one, the language of the device.
  let chosen = null;
  try { chosen = JSON.parse(localStorage.getItem('stars-progress-v1')).lang; } catch { /* no save yet */ }
  const lang = ['pl', 'en'].includes(chosen) ? chosen : /^pl\b/i.test(navigator.language || '') ? 'pl' : 'en';

  const root = document.documentElement;
  root.lang = lang;
  for (const el of document.body.querySelectorAll('[lang]')) {
    if (el.lang === lang) el.replaceWith(...el.childNodes);
    else el.remove();
  }
  if (lang === 'en') {
    for (const el of document.querySelectorAll('[data-en]')) {
      for (const name of ['title', 'aria-label', 'href']) if (el.hasAttribute(name)) el.setAttribute(name, el.dataset.en);
    }
  }

  window.StarsLang = { lang, tr: (pl, en) => (lang === 'pl' ? pl : en) };
})();
