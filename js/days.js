// Real recorded days beside what the model said from the same starting point.
import { world as loading, json, ask, layout, curve, calm, $, PLAY, PAUSE, Strip } from './common.js';
import { RailMap } from './railmap.js';
import { clock } from './words.js';

const DAYS = [['2026-12-08', 'Tue 8 Dec', 'An ordinary day'], ['2026-12-11', 'Fri 11 Dec', 'Derailment near Nagpur'], ['2026-12-17', 'Thu 17 Dec', 'Fog in the north'], ['2026-12-20', 'Sun 20 Dec', 'After the fog']], T0 = 240, T1 = 1439, SHOW = { trails: false, stain: false };
let W, maps, strip, t = 360, on = true, date = DAYS[2][0], begun = false, asked = 0;
export async function start() {
  if (begun) { maps?.forEach(m => m.resize()); return; } begun = true; W = await loading; await document.fonts.load('700 14px "Anek Latin"').catch(() => {});
  maps = ['real', 'model'].map(id => new RailMap($(id), W, { pad: [10, 6, 10, 6], levels: [15, 60, 180], labels: innerWidth > 1000 })); maps.forEach(m => { m.big = m.big.filter((_, q) => [0, 1, 2, 3, 4, 6, 7, 10].includes(q)); });
  strip = new Strip($('dline'), T0, T1, v => { t = v; draw(); });
  for (const [d, a, b] of DAYS) { const x = document.createElement('button'); x.innerHTML = '<b></b><span></span>'; x.children[0].textContent = a; x.children[1].textContent = b; x.setAttribute('aria-pressed', d === date); x.onclick = () => { date = d; for (const y of $('pick').children) y.setAttribute('aria-pressed', y === x); load(); }; $('pick').append(x); }
  $('known').onchange = load; $('dgo').onclick = () => { if (!on && t >= T1) t = +$('known').value; go(!on); };
  addEventListener('resize', () => { if ($('days').hidden) return; maps.forEach(m => m.resize()); draw(); twenty(held); });
  twenty(held = await json('../data/heldout.json')); await load(); requestAnimationFrame(tick);
}
let held, ready = false;
const go = v => { on = v; $('dgo').innerHTML = v ? PAUSE : PLAY; $('dgo').setAttribute('aria-label', v ? 'Pause' : 'Play'); };
async function load() {
  const me = ++asked, at = +$('known').value; $('days').classList.add('busy'); const r = await ask({ type: 'real', date, at }); if (me !== asked) return; $('days').classList.remove('busy');
  const plan = layout(W, r.runs), a = { ...plan, ...r.real }, b = { ...plan, ...r.model }; maps[0].setSim(a); maps[1].setSim(b);
  strip.lines = [{ c: curve(W, a, T0, T1, null, 15), fill: '#d81f2a' }, { c: curve(W, b, T0, T1, null, 15), line: '#12211c' }]; strip.marks = []; t = calm.matches ? at + 240 : at; ready = true; go(!calm.matches); bars(r.score); draw();
}
function draw() { if (!ready) return; maps[0].draw(t, SHOW); maps[1].draw(t, SHOW); strip.draw(t, clock(t)); }
let last = 0;
function tick(now) { requestAnimationFrame(tick); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (!on || !ready || document.hidden || $('days').hidden) return; if ($('real').getBoundingClientRect().bottom < 0) return; t = Math.min(T1, t + dt * 24); if (t >= T1) go(false); draw(); }
function bars(s) {
  const most = s.timetable; $('bars').innerHTML = '';
  for (const [n, v, us] of [['This model', s.model, true], ['“It stays as late as it is”', s.same], ['“The timetable is right”', s.timetable]]) { const d = document.createElement('div'); d.className = 'bar' + (us ? ' us' : ''); d.innerHTML = `<span></span><div><i style="width:${v / most * 78}%"></i>${v.toFixed(0)} min</div>`; d.firstChild.textContent = n; $('bars').append(d); }
}
function twenty({ days }) {
  const c = $('twenty'), d = Math.min(2, devicePixelRatio || 1), Wd = c.clientWidth, H = c.clientHeight; if (!Wd) return; c.width = Wd * d; c.height = H * d; const g = c.getContext('2d'); g.scale(d, d); g.font = '600 14px "Anek Latin"'; g.textBaseline = 'middle';
  const l = 44, top = 14, bot = 34, x = i => l + 18 + i * (Wd - l - 40) / (days.length - 1), y = v => H - bot - v / 55 * (H - top - bot);
  for (const v of [0, 20, 40]) { g.fillStyle = v ? '#b9cbc0' : '#12211c'; g.fillRect(l, y(v), Wd - l, v ? 1 : 2); g.fillStyle = '#4b6157'; g.textAlign = 'right'; g.fillText(v ? `${v}` : '0 min', l - 6, y(v)); }
  days.forEach(([day, n, a, b, z], i) => { g.strokeStyle = '#9fb3a8'; g.lineWidth = 2; g.beginPath(); g.moveTo(x(i), y(a)); g.lineTo(x(i), y(z)); g.stroke(); for (const [v, r, f] of [[z, 5, '#dfe9e2'], [b, 5, '#8ba396'], [a, 6.5, '#12211c']]) { g.fillStyle = f; g.beginPath(); g.arc(x(i), y(v), r, 0, 7); g.fill(); g.strokeStyle = '#4b6157'; g.lineWidth = 1.5; if (f !== '#12211c') g.stroke(); } g.fillStyle = '#4b6157'; g.textAlign = 'center'; if (Wd > 600 || i % 3 === 0) g.fillText(day, x(i), H - 14); });
  const tot = days.reduce((s, q) => s + q[1], 0), m = k => (days.reduce((s, q) => s + q[1] * q[k], 0) / tot).toFixed(0);
  $('twentysay').textContent = `Black is the model: ${m(2)} minutes off. Grey assumes nothing changes: ${m(3)}. White trusts the timetable: ${m(4)}. Lower is better.`;
}
export const debug = () => ({ maps, set: v => { t = v; go(false); draw(); } });
