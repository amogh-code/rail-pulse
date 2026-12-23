// The map: stop a station, watch who gets it next. Also the hunt, which is the same map with five tries.
import { world as loading, json, ask, layout, curve, km, calm, $, PLAY, PAUSE, Strip } from './common.js';
import { RailMap } from './railmap.js';
import { WHY } from './engine.js';
import { REASON, icon, clock, HINDI, trainName } from './words.js';

const T0 = 300, T1 = 2760, STOP_AT = 480, FOG = { kind: 'fog', lon: 80, lat: 27.2, km: 420, from: 300, to: 660, slow: 0.8 };
const phone = () => innerWidth <= 760;
let W, map, strip, plan, sim = null, t = 395, playing = true, speed = 1, events = [], busy = 0, picked = null, chain = null, mode = 'play', cam = null, active = true, shown = {}, fresh = true, tries = [], truth = null, cache = new Map(), hwh, ended = false;

const pads = () => (phone() ? [events.length ? 270 : 170, 6, 200, 6] : [70, mode === 'hunt' ? 296 : 60, 118, Math.min(420, innerWidth * (mode === 'hunt' ? 0.25 : 0.27))]);

export async function start() {
  W = await loading; plan = layout(W, W.day(2, T0, 2880));
  await document.fonts.load('700 14px "Anek Latin"').catch(() => {}); document.fonts.load('600 13px "Anek Devanagari"', 'अ').then(() => map && (map.dirty = true)).catch(() => {});
  map = new RailMap($('map'), W, { pad: pads() });
  const calls = new Float32Array(W.stations.length); for (const s of W.stop) calls[s]++; const top = calls.reduce((a, b) => Math.max(a, b), 1); map.weight = calls.map(v => Math.sqrt(v / top)); W.calls = calls;
  hwh = W.stations.findIndex(s => s.code === 'HWH');
  strip = new Strip($('line'), T0, T1, v => { t = v; ended = false; shown = {}; paint(); });
  map.marks = [board(hwh)];
  pointer(); buttons(); addEventListener('resize', () => { map.pad = pads(); map.resize(); paint(); });
  use(await get([])); $('load').classList.add('done');
  get([stopEvent(hwh, 120)]);                       // so the first tap answers at once
  requestAnimationFrame(tick);
}

const board = (id, stop = false) => ({ kind: 'board', board: true, id, stop, hindi: HINDI[W.stations[id].code] });
const stopEvent = (id, min) => ({ kind: 'station', id, from: STOP_AT, to: STOP_AT + min });

function get(ev) {
  const key = JSON.stringify(ev); if (cache.has(key)) return cache.get(key);
  const p = ask({ type: 'day', weekday: 2, from: T0, to: 2880, events: ev }).then(r => dress(r, ev));
  cache.set(key, p); if (cache.size > 14) cache.delete(cache.keys().next().value); return p;
}
// Turn a raw run into something that can be told as a story.
function dress(r, ev) {
  const s = { ...plan, ...r, ev }, { inf } = s;
  s.order = []; for (let i = 0; i < s.n; i++) if (!isNaN(inf.t[i])) s.order.push(i); s.order.sort((a, b) => inf.t[a] - inf.t[b]);
  s.curve = curve(W, s, T0, T1, inf.t);
  const from = ev.map(e => (e.kind === 'station' ? W.stations[e.id] : e)); s.far = []; s.farId = -1; let best = 0, gen = 0; s.gens = [];
  const reach = []; s.reach = new Uint16Array(W.nSec);
  for (const i of s.order) {
    const o = s.roff[i], b = s.base[i], L = s.roff[i + 1] - o;
    for (let j = inf.node[i]; j < L; j += 1) { const a = s.A[o + j]; if (a - W.na[b + j] - s.shift[i] >= 3) { reach.push([a, W.node[b + j]]); if (j) s.reach[W.es[b + j - 1] >> 1]++; } }
  }
  reach.sort((a, b) => a[0] - b[0]); const seen = new Map();
  for (const [at, u] of reach) { let d = seen.get(u); if (d === undefined) { d = Math.min(...from.map(f => km(f, W.stations[u]))); seen.set(u, d); } if (d > best) { best = d; s.far.push([at, d]); s.farId = u; } }
  for (const i of s.order) { gen = Math.max(gen, inf.gen[i]); s.gens.push(gen); }
  s.end = T1; for (let q = s.curve.length - 1; q > 0; q--) if (s.curve[q] > s.order.length * 0.004 + 0.5) { s.end = Math.min(T1, T0 + (q + 4) * 5); break; }
  s.lost = 0; for (const i of s.order) { let q = s.roff[i + 1] - 1; while (isNaN(s.A[q])) q--; s.lost += Math.max(0, s.A[q] - W.na[s.base[i] + q - s.roff[i]] - s.shift[i]); }
  return s;
}
function use(s) {
  sim = s; map.setSim(s); chain = picked = null; $('chain').hidden = true; ended = false; shown = {};
  strip.lines = [{ c: s.curve, fill: '#d81f2a' }]; strip.marks = s.ev; paint();
}

async function apply(ev, { from = STOP_AT - 12 } = {}) {
  events = ev; fresh = false; tools(); map.marks = ev.map(e => (e.kind === 'station' ? board(e.id, true) : e)); const me = ++busy; $('load').classList.remove('done');
  try { const s = await get(ev); if (me !== busy) return; use(s); if (ev.length) { t = Math.min(from, ...ev.map(e => e.from - 8)); go(true); } film(); paint(); }
  catch (e) { $('head').textContent = 'That did not run.'; $('sub').textContent = 'Reload the page to try again.'; }
  finally { if (me === busy) $('load').classList.add('done'); }
}
// Start close on the stopped station, then pull back as fast as the delay travels.
function film() { map.pad = pads(); map.resize(); cam = events.length === 1 && events[0].kind === 'station' && !calm.matches ? { id: events[0].id, r: 130 } : null; if (cam) map.look(cam.id, cam.r); else map.home(); }
const farAt = v => { let far = 0; for (const [a, d] of sim.far) { if (a > v) break; far = d; } return far; };
function follow(dt) { if (!cam) return; const goal = ended ? 3000 : Math.max(130, farAt(t) * 1.25 + 40), was = cam.r; cam.r += (goal - was) * Math.min(1, dt * 1.6); if (Math.abs(cam.r - was) / was > 0.0015 && was < 2600) map.look(cam.id, cam.r); }
function stopStation(id) {
  if (mode === 'hunt') return guess(id);
  if (events.some(e => e.id === id)) return;
  apply([...events.filter(e => e.kind === 'station').slice(-3), ...events.filter(e => e.kind === 'fog'), stopEvent(id, 120)]);
}
const go = v => { playing = v; $('go').innerHTML = v ? PAUSE : PLAY; $('go').setAttribute('aria-label', v ? 'Pause' : 'Play'); };

function tools() {
  $('clear').hidden = !events.length; $('fog').hidden = mode === 'hunt' || events.some(e => e.kind === 'fog');
  $('stops').innerHTML = ''; if (mode === 'hunt') return;
  events.forEach((e, q) => {
    const d = document.createElement('div'), fog = e.kind === 'fog'; d.className = 'stop' + (fog ? ' fog' : '');
    const v = fog ? Math.round(e.slow * 100) : e.to - e.from, say = x => (fog ? `${x}% slower` : x < 60 ? `${x} min` : `${x / 60} h`);
    d.innerHTML = `<span></span><div class="len"><input type="range" ${fog ? 'min="20" max="140" step="20"' : 'min="30" max="360" step="30"'} value="${v}"></div><small>${say(v)}</small><button class="x" aria-label="Remove">×</button>`;
    d.firstChild.textContent = fog ? 'Fog' : W.stations[e.id].name; const r = d.querySelector('input'); r.setAttribute('aria-label', fog ? 'How thick the fog is' : `How long ${W.stations[e.id].name} stops`);
    r.oninput = () => { d.querySelector('small').textContent = say(+r.value); };
    r.onchange = () => { const n = events.slice(); n[q] = fog ? { ...e, slow: r.value / 100 } : stopEvent(e.id, +r.value); apply(n); };
    d.querySelector('.x').onclick = () => { const n = events.filter((_, k) => k !== q); n.length ? apply(n) : clear(); };
    $('stops').append(d);
  });
}
async function clear() { events = []; ++busy; fresh = true; tools(); map.marks = mode === 'play' ? [board(hwh)] : []; cam = null; map.pad = pads(); map.resize(); map.home(); use(await get([])); t = 395; go(true); }

function buttons() {
  $('go').onclick = () => { if (!playing && t >= T1 - 1) t = STOP_AT - 12; go(!playing); };
  $('speed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 4 : 1; $('speed').textContent = speed + '×'; };
  $('fog').onclick = () => apply([...events, { ...FOG }], { from: FOG.from });
  $('clear').onclick = clear; $('reveal').onclick = reveal;
  const f = $('find'), list = $('found'); let hits = [], on = 0;
  const show = () => { list.innerHTML = ''; hits.forEach((i, q) => { const b = document.createElement('button'); b.textContent = W.stations[i].name; b.className = q === on ? 'on' : ''; b.onpointerdown = e => { e.preventDefault(); take(i); }; list.append(b); }); list.hidden = !hits.length; };
  const take = i => { f.value = ''; hits = []; show(); f.blur(); stopStation(i); };
  f.oninput = () => { const q = f.value.trim().toLowerCase(); on = 0; hits = q.length < 2 ? [] : W.stations.filter(s => s.name.toLowerCase().includes(q) || s.code.toLowerCase() === q).sort((a, b) => W.calls[b.id] * (b.name.toLowerCase().startsWith(q) ? 9 : 1) - W.calls[a.id] * (a.name.toLowerCase().startsWith(q) ? 9 : 1)).slice(0, 6).map(s => s.id); show(); };
  f.onkeydown = e => { if (e.key === 'Enter' && hits.length) take(hits[on]); else if (e.key === 'Escape') { hits = []; show(); } else if (hits.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); on = (on + (e.key === 'ArrowDown' ? 1 : hits.length - 1)) % hits.length; show(); } };
  f.onblur = () => { hits = []; show(); };
}

function pointer() {
  const c = $('map'), P = new Map(); let moved = 0, fogDrag = null, pinch = 0;
  const xy = e => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  c.addEventListener('pointerdown', e => {
    c.setPointerCapture(e.pointerId); const p = xy(e); P.set(e.pointerId, p); if (P.size === 1) { moved = 0; const f = map.marks.find(m => m.kind === 'fog');
      if (f && mode === 'play') { const x = f.lon * Math.cos(23 * Math.PI / 180) * map.s + map.tx, y = -f.lat * map.s + map.ty; if (Math.hypot(p[0] - x, p[1] - y) < f.km / 111 * map.s * 0.7) fogDrag = f; } }
    else { const [a, b] = [...P.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); fogDrag = null; }
  });
  c.addEventListener('pointermove', e => {
    const p = xy(e), q = P.get(e.pointerId); if (!q) return;
    if (moved > 5 && !fogDrag) cam = null;
    const dx = p[0] - q[0], dy = p[1] - q[1]; P.set(e.pointerId, p); if (P.size === 1) moved += Math.hypot(dx, dy);
    if (P.size === 2) { const [a, b] = [...P.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); moved = 99; map.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / pinch); pinch = d; }
    else if (moved > 5) { if (fogDrag) { fogDrag.lon += dx / map.s / Math.cos(23 * Math.PI / 180); fogDrag.lat -= dy / map.s; } else map.pan(dx, dy); }
    if (!playing) paint();
  });
  const up = e => {
    const p = P.get(e.pointerId); P.delete(e.pointerId); if (!p || e.type === 'pointercancel') { fogDrag = null; return; }
    if (moved > 5) { if (fogDrag) { const f = { ...fogDrag }; fogDrag = null; apply(events.map(x => (x.kind === 'fog' ? f : x)), { from: f.from }); } return; }
    fogDrag = null; if (P.size) return;
    const tr = mode === 'play' && events.length ? map.trainAt(p[0], p[1], phone() ? 18 : 12) : null; if (tr !== null) return pick(tr);
    if (picked !== null) { picked = chain = null; $('chain').hidden = true; paint(); return; }
    for (const m of map.marks) if (m.board && Math.abs(p[0] - map.px(m.id)) < 74 && p[1] < map.py(m.id) + 12 && p[1] > map.py(m.id) - 62) return stopStation(m.id);
    const s = map.stationAt(p[0], p[1]); if (s !== null) stopStation(s);
  };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  c.addEventListener('wheel', e => { e.preventDefault(); cam = null; const p = xy(e); map.zoomAt(p[0], p[1], Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016))); if (!playing) paint(); }, { passive: false });
  c.addEventListener('keydown', e => { const d = { ArrowLeft: [60, 0], ArrowRight: [-60, 0], ArrowUp: [0, 60], ArrowDown: [0, -60] }[e.key]; if (d) map.pan(...d); else if (e.key === '+' || e.key === '=') map.zoomAt(map.W / 2, map.H / 2, 1.4); else if (e.key === '-') map.zoomAt(map.W / 2, map.H / 2, 1 / 1.4); else if (e.key === 'Enter' && fresh && mode === 'play') return stopStation(hwh); else return; e.preventDefault(); paint(); });
}

// Follow a late train back to where its lateness began.
function pick(i) {
  if (isNaN(sim.inf.t[i])) return; picked = i; const list = [i], { inf } = sim; while (inf.parent[list[0]] >= 0 && list.length < 40) list.unshift(inf.parent[list[0]]);
  const at = q => W.node[sim.base[q] + inf.node[q]], paths = [], stops = [];
  list.forEach((q, k) => {
    const b = sim.base[q], L = sim.roff[q + 1] - sim.roff[q]; let j = inf.node[q], end = L - 1; stops.push(at(q));
    if (k + 1 < list.length) { const u = at(list[k + 1]); for (let x = j; x < L; x++) if (W.node[b + x] === u) { end = x; break; } } else { end = j; while (end < L - 1 && sim.A[sim.roff[q] + end + 1] <= t) end++; }
    paths.push(Array.from(W.node.subarray(b + j, b + end + 1)));
  });
  chain = { paths, stops }; const n = trainName(W, plan.train[i]), box = $('chain'), late = lateNow(i);
  box.innerHTML = `<button class="x" aria-label="Close">×</button><h2></h2><p></p><ol></ol>`; box.querySelector('h2').textContent = `${n.num} ${n.from} to ${n.to}`; box.querySelector('p').textContent = `${late} min late`;
  const root = document.createElement('li'); root.innerHTML = `<i class="src">${icon(WHY.STOP)}</i><div><b></b><span></span></div>`; root.querySelector('b').textContent = events.map(e => (e.kind === 'fog' ? 'Fog' : W.stations[e.id].name)).join(' and '); root.querySelector('span').textContent = `${events[0].kind === 'fog' ? 'Rolled in' : 'Stopped'} at ${clock(events[0].from)}`; box.querySelector('ol').append(root);
  list.forEach((q, k) => {
    const m = trainName(W, plan.train[q]), li = document.createElement('li'), why = inf.why[q]; li.innerHTML = `<i>${icon(why)}</i><div><b></b><span></span></div>`;
    li.querySelector('b').textContent = `${m.num} ${m.kind}`; li.querySelector('span').textContent = `${REASON[why][0]} at ${W.stations[at(q)].name}, ${clock(inf.t[q])}`; box.querySelector('ol').append(li);
  });
  box.querySelector('.x').onclick = () => { picked = chain = null; box.hidden = true; paint(); }; box.hidden = false; box.scrollTop = 0; go(false);
  cam = null; map.focus([...new Set([...paths.flat(), ...stops])], 7); paint();
}
function lateNow(i) { const o = sim.roff[i], b = sim.base[i], L = sim.roff[i + 1] - o; let j = 0; while (j < L - 1 && sim.A[o + j + 1] <= t) j++; return Math.round(Math.max(sim.A[o + j] - W.na[b + j] - sim.shift[i], (sim.D[o + j] <= t ? sim.D[o + j] : t) - W.nd[b + j] - sim.shift[i])); }

const put = (id, v) => { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } };
function paint() {
  if (!map || !sim) return; const live = map.draw(t, { chain, quiet: !!chain, reach: ended ? sim.reach : null }); strip.draw(t, clock(t));
  if (mode === 'hunt') return; const said = $('say');
  if (!events.length) { said.className = 'say'; put('head', 'Stop a station.'); put('sub', 'Tap Howrah. Or any other.'); $('facts').hidden = $('key').hidden = true; return; }
  let k = 0; const { order, inf } = sim; { let lo = 0, hi = order.length; while (lo < hi) { const m = (lo + hi) >> 1; inf.t[order[m]] <= t ? (lo = m + 1) : (hi = m); } k = lo; }
  const far = farAt(ended ? 1e9 : t); if (ended) k = order.length;
  said.className = 'say count'; $('facts').hidden = $('key').hidden = false; put('head', k.toLocaleString('en-IN')); put('f-km', Math.round(far).toLocaleString('en-IN')); put('f-gen', k ? sim.gens[k - 1] : 0); put('f-min', Math.round((ended ? sim.lost : live.lost) / 60).toLocaleString('en-IN'));
  put('sub', ended ? 'trains caught. Tap a red one to see who gave it.' : k === 1 ? 'train caught' : 'trains caught');
}
let last = 0;
function tick(now) {
  requestAnimationFrame(tick); if (!active || document.hidden) { last = now; return; }
  const dt = Math.min(0.05, (now - last) / 1000), z = map.zoom; last = now; if (!playing) { follow(dt); if (map.dirty || map.zoom !== z) { map.dirty = false; paint(); } return; }
  if (events.length) { if (t < sim.end) { t = Math.min(sim.end, t + dt * 26 * speed); if (t >= sim.end) { ended = true; t = peak(); if (cam) cam.r = Math.max(cam.r, 400); go(false); } } else { ended = true; go(false); } }
  else { t += dt * (calm.matches ? 0 : 5) * speed; if (t > 1380) t = 395; }
  follow(dt); paint();
}
// Finish while many trains are still late and well spread out, so there are plenty to tap.
function peak() { const v = sim.curve.reduce((a, b) => Math.max(a, b), 0); let b = 0; sim.curve.forEach((x, q) => { if (x > v * 0.6) b = q; }); return Math.min(sim.end, T0 + b * 5); }

// ---------- the hunt ----------
export async function show(m) {
  active = m === 'play' || m === 'hunt'; if (!active || !map) return; if (m === mode && mode !== 'hunt') { paint(); return; }
  if (m === 'hunt') { mode = m; tries = []; truth ||= await json('../data/pressure.json'); $('guess').hidden = false; $('reveal').hidden = true; $('reveal').textContent = 'Show every answer'; cam = null; say('Find India’s weakest point.', 'Two hours, five tries. Which station hurts the most trains?'); events = []; map.marks = []; map.pad = pads(); map.resize(); map.home(); tools(); board5(); use(await get([])); t = 395; go(true); }
  else if (mode !== 'play') { mode = 'play'; $('guess').hidden = true; clear(); }
}
function say(a, b) { $('say').className = 'say ask'; $('facts').hidden = $('key').hidden = true; $('head').textContent = a; $('sub').textContent = b; shown = {}; }
function board5() {
  const best = truth[0][1]; $('tries').innerHTML = ''; const top = Math.max(0, ...tries.map(x => x.n));
  for (let q = 0; q < 5; q++) { const d = document.createElement('div'), x = tries[q]; d.className = 'try' + (x ? '' : ' empty') + (x && x.n === top ? ' best' : ''); if (x) { d.innerHTML = '<i></i><span></span><b></b>'; d.children[1].textContent = W.stations[x.id].name; d.children[2].textContent = x.n; requestAnimationFrame(() => requestAnimationFrame(() => { d.firstChild.style.width = Math.min(100, x.n / best * 100) + '%'; })); } $('tries').append(d); }
}
async function guess(id) {
  if (tries.length >= 5 || tries.some(x => x.id === id)) return; const slot = { id, n: 0 }; tries.push(slot); events = [stopEvent(id, 120)]; map.marks = [board(id, true)]; const me = ++busy; $('load').classList.remove('done');
  const s = await get(events); slot.n = s.order.length; board5(); if (me === busy) { use(s); t = STOP_AT - 8; film(); speed = Math.max(speed, 2); $('speed').textContent = speed + '×'; go(true); $('load').classList.add('done'); }
  const best = Math.max(...tries.map(x => x.n)), rank = truth.filter(x => x[1] > best).length + 1, left = 5 - tries.length;
  if (left && rank > 1) say(`${slot.n} trains.`, slot.n === best ? `Your best so far. ${left} ${left === 1 ? 'try' : 'tries'} left.` : `Not your best. ${left} ${left === 1 ? 'try' : 'tries'} left.`);
  else { say(rank === 1 ? 'You found it.' : `Number ${rank}.`, rank === 1 ? `${W.stations[truth[0][0]].name}: ${truth[0][1]} trains.` : `Your best station is number ${rank} in India. In this model the weakest point hits ${truth[0][1]} trains.`); $('reveal').hidden = false; while (tries.length < 5) tries.push({ id: -1 - tries.length, n: 0, none: true }); tries = tries.filter(x => !x.none); board5(); tries.full = true; }
}
async function reveal() {
  if ($('reveal').textContent !== 'Show every answer') { mode = ''; return show('hunt'); }
  const best = truth[0][1]; events = []; ++busy; cam = null; map.home(); use(await get([])); map.marks = [...truth].reverse().map(([id, n]) => ({ kind: 'heat', id, a: 0.12 + 0.5 * (n / best) ** 1.5, r: 2 + 17 * (n / best) ** 1.3 })); map.marks.push(board(truth[0][0], true));
  say(W.stations[truth[0][0]].name + '.', `Two hours there make ${best} trains late. Bigger circle, more trains.`); $('tries').innerHTML = '';
  truth.slice(0, 5).forEach(([id, n], q) => { const d = document.createElement('div'); d.className = 'try' + (q ? '' : ' best'); d.innerHTML = `<i style="width:${n / best * 100}%"></i><span></span><b>${n}</b>`; d.children[1].textContent = W.stations[id].name; $('tries').append(d); });
  $('reveal').textContent = 'Play again'; paint();
}
export const debug = () => ({ map, sim, t, set: v => { t = v; paint(); }, go, pick, peak, W });
