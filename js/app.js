import { $ } from './common.js';
import * as play from './play.js';
const pages = ['play', 'lessons', 'hunt', 'days'], made = {};
async function route() {
  const at = pages.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'play', map = at === 'play' || at === 'hunt'; document.body.dataset.at = at;
  document.querySelectorAll('nav a').forEach(a => (a.hash === '#' + at ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  $('stage').hidden = !map; $('lessons').hidden = at !== 'lessons'; $('days').hidden = at !== 'days'; document.querySelector('footer').hidden = map; scrollTo(0, 0);
  if (at === 'lessons' || at === 'days') { made[at] ||= import(`./${at}.js`); (await made[at]).start(); }
  await ready; if ((document.body.dataset.at === at)) play.show(at);
}
const ready = play.start().catch(e => { console.error(e); $('head').textContent = 'The trains did not load.'; $('sub').textContent = 'Check your connection and reload.'; });
addEventListener('hashchange', route); route();
window.railpulse = play.debug;
