// Six toys, one per way a delay spreads. Each is a graph railways really use: time across, distance up,
// every train a line. The trains run on the same engine as the map.
import { toy, play, crowd, tipping } from './toy.js';
import { shade, INK } from './railmap.js';
import { clock } from './words.js';
import { calm } from './common.js';

const row = (n, d, names) => Array.from({ length: n }, (_, i) => ({ name: names[i], km: i * d }));
const A = ['Agra', 'Tundla', 'Etawah', 'Phaphund', 'Rura', 'Panki', 'Kanpur'], B = ['Ratnagiri', 'Nivasar', 'Adavali', 'Vilavade', 'Rajapur', 'Vaibhavwadi'], C = ['Howrah', 'Liluah', 'Uttarpara', 'Rishra', 'Seoraphuli', 'Bandel'];

export const LESSONS = [
  { id: 'cushion', head: 'Hide a few minutes.', say: 'Every timetable carries spare time. Add enough for a train that left 20 late to arrive on time.', know: 'Spare time soaks up lateness. It also makes every trip longer, every day.', h0: 360, end: 210,
    ctl: [{ k: 'c', name: 'Spare time', min: 0, max: 40, step: 2, v: 0, say: v => `${v} min` }],
    make: s => ({ stops: row(7, 20, A), double: Array(6).fill(1), trains: [{ up: 1, dep: 15, pace: 1, cushion: s.c / 120 }] }), events: [{ kind: 'train', run: 0, node: 0, min: 20 }],
    out: (r, s) => [[Math.round(r.late[0]), 'min late', r.late[0] < 1], [130 + s.c, 'min trip', null]], win: r => r.late[0] < 1 },
  { id: 'behind', head: 'Send fewer trains.', say: 'The line shuts for 20 minutes. Keep six trains an hour, and let no more than five run late.', know: 'Pack a line full and one stop never clears. Leave gaps and it heals by itself.', h0: 420, end: 230,
    ctl: [{ k: 'g', name: 'A train every', min: 6, max: 20, step: 1, v: 6, say: v => `${v} min` }],
    make: s => ({ stops: row(6, 8, C), double: Array(5).fill(1), trains: Array.from({ length: Math.floor(180 / s.g) + 1 }, (_, i) => ({ up: 1, dep: i * s.g, pace: 1, cushion: 0.03 })) }), events: s => [{ kind: 'section', id: 1, from: s.g + 7.5, to: s.g + 27.5 }],
    out: (r, s) => [[r.caught, r.caught === 1 ? 'late train' : 'late trains', r.caught <= 5], [(60 / s.g).toFixed(1).replace('.0', ''), 'trains an hour', s.g <= 10]], win: (r, s) => r.caught <= 5 && s.g <= 10 },
  { id: 'single', head: 'Lay two second tracks.', say: 'On one track, trains can only pass at stations. Tap two stretches to double them, so the late train hurts nobody else.', know: 'Two well-placed tracks work as well as five. Where matters more than how many.', h0: 360, end: 460, tap: 2,
    ctl: [], make: s => { const tr = []; for (let i = 0; i < 6; i++) for (const up of [1, 0]) tr.push({ up, dep: (up ? 0 : 15) + i * 60, pace: 1 / 1.05, cushion: 0.05, dwell: 3 }); return { stops: row(6, 12, B), double: s.d, trains: tr }; }, init: { d: [0, 0, 0, 0, 0] }, events: [{ kind: 'train', run: 4, node: 1, min: 50 }],
    out: (r, s) => [[r.caught - 1, 'others made late', r.caught === 1], [2 - s.d.reduce((a, b) => a + b, 0), 'tracks left', null]], win: r => r.caught === 1 },
  { id: 'coaches', head: 'Turn it around.', say: 'One set of coaches runs all day, up and down. The first trip is held for 30 minutes. Be on time by the fourth, and still fit 11 trips.', know: 'Lateness stays with the coaches, not the train number. Rest at each end wears it down.', h0: 300, end: 960,
    ctl: [{ k: 'g', name: 'Rest between trips', min: 10, max: 40, step: 1, v: 12, say: v => `${v} min` }],
    make: s => { const tr = [], links = []; let t = 0; for (let i = 0; t + 68 <= 960; i++) { tr.push({ up: i % 2 === 0, dep: t, pace: 1, dwell: 2 }); if (i) links.push([i - 1, i, s.g]); t += 68 + s.g; } return { stops: row(6, 12, C), double: Array(5).fill(1), trains: tr, links }; }, events: [{ kind: 'train', run: 0, node: 1, min: 30 }], opt: { turn: 10 },
    out: r => [[r.late.filter(x => x >= 1).length, 'late trips', (r.late[3] ?? 9) < 1], [r.late.length, 'trips a day', r.late.length >= 11]], win: r => r.late[3] < 1 && r.late.length >= 11 },
  { id: 'first', head: 'Who goes first?', say: 'A fast train is late behind slow ones. Letting it pass usually costs less. Find a lateness where it costs more.', know: 'No rule is always right. This is what controllers weigh, all day, by hand.', h0: 480, end: 260,
    ctl: [{ k: 'l', name: 'Fast train is late by', min: 0, max: 50, step: 5, v: 15, say: v => `${v} min` }, { k: 'w', seg: [['Fast train first', true], ['First come, first served', false]], v: true }],
    make: () => ({ stops: row(7, 12, A), double: Array(6).fill(1), trains: [{ cat: 12, up: 1, dep: 0, pace: 1.5, dwell: 2, wait: { 3: 14 } }, { cat: 1, up: 1, dep: 38, pace: 0.8, dwell: 0 }, { cat: 12, up: 1, dep: 70, pace: 1.5, dwell: 2 }] }), events: s => [{ kind: 'train', run: 1, node: 0, min: s.l }], optOf: true,
    out: (r, s, both) => [[Math.round(both[0].total), 'min lost, fast first', both[0].total <= both[1].total], [Math.round(both[1].total), 'min lost, first come', both[1].total <= both[0].total]], win: (r, s, both) => both[0].total > both[1].total + 1 },
  { id: 'tip', head: 'Find the tipping point.', say: '160 trains wait for each other all day. Each row is a train. Take the cushion as low as it goes before the red never clears.', know: 'Just above this cushion the day heals. A few seconds less, and it never does.', crowd: true,
    ctl: [{ k: 'B', name: 'Cushion at every stop', min: 1, max: 5, step: 0.05, v: 4.4, say: v => `${(+v).toFixed(2)} min` }, { k: 'K', seg: [['Waits for 1', 2], ['2', 3], ['3', 4], ['4', 5]], v: 2 }] },
];

const SIGNAL = '<svg class="signal" viewBox="0 0 74 104" role="img" aria-label="Signal"><path d="M34 80h6v24h-6z" fill="#12211c"/><rect x="14" y="0" width="46" height="84" rx="23" fill="#12211c"/><circle class="r" cx="37" cy="24" r="15"/><circle class="g" cx="37" cy="60" r="15"/></svg>';
let begun = false;
// Used by the tests: tries every setting of a lesson and says which ones turn the signal green.
export function solve(L) {
  let options = [{ ...(L.init || {}) }]; for (const c of L.ctl) { const v = c.seg ? c.seg.map(x => x[1]) : Array.from({ length: Math.round((c.max - c.min) / c.step) + 1 }, (_, i) => c.min + i * c.step); options = options.flatMap(o => v.map(x => ({ ...o, [c.k]: x }))); }
  if (L.tap) options = [0, 1, 2, 3, 4].flatMap(a => [0, 1, 2, 3, 4].filter(b => b > a).map(b => ({ d: [0, 1, 2, 3, 4].map(q => +(q === a || q === b)) }))).concat({ d: [0, 0, 0, 0, 0] });
  const won = options.filter(s => (L.crowd ? tip(s).near : outcome(L, s).won)), first = { ...(L.init || {}), ...Object.fromEntries(L.ctl.map(c => [c.k, c.v])) };
  if (!won.length) throw new Error('no way to win'); if (L.crowd ? tip(first).near : outcome(L, first).won) throw new Error('already won');
  return `${won.length} of ${options.length} settings win`;
}
function outcome(L, s) {
  const spec = L.make(s), w = toy(spec), ev = typeof L.events === 'function' ? L.events(s) : L.events, both = L.optOf ? [true, false].map(x => play(w, ev, { ...L.opt, giveWay: x })) : null;
  const sim = both ? both[s.w ? 0 : 1] : play(w, ev, L.opt); return { spec, w, sim, cells: L.out(sim, s, both), won: L.win(sim, s, both) };
}
function tip(s) { const r = crowd({ K: s.K, B: s.B, n: 160, steps: 260 }), end = r.mean(r.steps - 1), clears = r.slope < 0.02 && end < 4, exact = tipping(s.K); return { r, end, clears, exact, near: clears && s.B < exact + 0.1 }; }
export function start() {
  if (begun) return; begun = true; const root = document.getElementById('lessons'), all = [];
  for (const L of LESSONS) {
    const s = { ...(L.init || {}) }, el = document.createElement('section'); el.className = 'lesson'; el.id = 'l-' + L.id;
    el.innerHTML = `<header><h2></h2>${SIGNAL}<p></p></header><canvas data-busy></canvas><div class="ctl"></div>`; el.querySelector('h2').textContent = L.head; el.querySelector('p').textContent = L.say;
    const ctl = el.querySelector('.ctl'), out = document.createElement('div'); out.className = 'out';
    for (const c of L.ctl) {
      s[c.k] = c.v;
      if (c.seg) { const d = document.createElement('div'); d.className = 'seg'; for (const [t, v] of c.seg) { const b = document.createElement('button'); b.textContent = t; b.setAttribute('aria-pressed', v === c.v); b.onclick = () => { s[c.k] = v; for (const x of d.children) x.setAttribute('aria-pressed', x === b); view.change(); }; d.append(b); } ctl.append(d); }
      else { const l = document.createElement('label'); l.innerHTML = `<span></span><output></output><input type="range" min="${c.min}" max="${c.max}" step="${c.step}" value="${c.v}">`; l.children[0].textContent = c.name; l.children[1].textContent = c.say(c.v); l.children[2].oninput = e => { s[c.k] = +e.target.value; l.children[1].textContent = c.say(s[c.k]); view.change(); }; ctl.append(l); }
    }
    ctl.append(out); root.append(el);
    const view = (L.crowd ? Crowd : Chart)(el.querySelector('canvas'), L, s, (cells, won) => { out.innerHTML = ''; for (const [n, t, ok] of cells) { const d = document.createElement('div'); d.className = ok === null ? '' : ok ? 'good' : 'bad'; d.innerHTML = '<b></b>'; d.firstChild.textContent = n; d.append(t); out.append(d); } el.classList.toggle('won', won); el.querySelector('header p').textContent = won ? L.know : L.say; el.querySelector('.signal').setAttribute('aria-label', won ? 'Signal: green' : 'Signal: red'); });
    all.push(view); new IntersectionObserver(e => { view.seen(e[e.length - 1].isIntersecting); }, { threshold: 0.25 }).observe(el.querySelector('canvas'));
  }
  addEventListener('resize', () => all.forEach(v => v.draw()));
  let last = 0; const loop = now => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - last) / 1000); last = now; if (document.hidden || root.hidden) return; for (const v of all) if (v.on) v.step(dt); }; requestAnimationFrame(loop);
}

function fit(c) { const d = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (!W) return null; if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); return [g, W, H]; }

// Left: the track itself, with trains on it. Right: the same trains, drawn by a pen as time passes.
function Chart(c, L, s, tell) {
  let sim, w, spec, t = 0; const v = { on: false };
  v.change = () => {
    const o = outcome(L, s); ({ spec, w, sim } = o); tell(o.cells, o.won); if (calm.matches) t = L.end; v.draw();
  };
  v.seen = on => { if (on && !v.on && t >= L.end) t = calm.matches ? L.end : 0; v.on = on; };
  v.step = dt => { if (t >= L.end + 1) return; t = Math.min(L.end + 1, t + dt * L.end / 9); v.draw(); };
  const geo = (W, H) => { const l = W < 600 ? 92 : 190, top = 22, bot = 34, most = spec.stops[spec.stops.length - 1].km; return { l, x: m => l + m / L.end * (W - l - 14), y: k => H - bot - k / most * (H - top - bot), track: W < 600 ? 72 : 158 }; };
  v.draw = () => {
    const f = fit(c); if (!f || !sim) return; const [g, W, H] = f, { l, x, y, track } = geo(W, H), S = spec.stops, small = W < 600;
    g.textBaseline = 'middle'; g.font = `600 ${small ? 12 : 14}px "Anek Latin"`;
    for (let h = Math.ceil(L.h0 / 60) * 60 - L.h0, st = L.end > 500 ? 120 : 60; h <= L.end; h += st) { g.fillStyle = '#d3dfd7'; g.fillRect(x(h), 14, 1.5, H - 44); g.fillStyle = '#4b6157'; g.textAlign = 'center'; if (x(h) < W - 20) g.fillText(clock(L.h0 + h), Math.max(l + 18, x(h)), H - 13); }
    S.forEach((q, i) => { g.fillStyle = '#c3d2c9'; g.fillRect(l, y(q.km) - 0.75, W - l - 14, 1.5); g.fillStyle = INK; g.textAlign = 'right'; g.fillText(small ? q.name.slice(0, 8) : q.name, track - 15, y(q.km) + 1); });
    // the track
    for (let i = 0; i + 1 < S.length; i++) { const a = y(S[i].km), b = y(S[i + 1].km), dbl = spec.double[i]; if (L.tap && dbl) { g.fillStyle = 'rgba(255,198,11,.3)'; g.fillRect(l, b, W - l - 14, a - b); } g.strokeStyle = INK; g.lineWidth = 2.5; for (const o of dbl ? [-4, 4] : [0]) { g.beginPath(); g.moveTo(track + o, a); g.lineTo(track + o, b); g.stroke(); } if (L.tap && !dbl && s.d.reduce((p, q) => p + q, 0) < L.tap) { g.setLineDash([3, 5]); g.lineWidth = 1.5; g.strokeRect(track - 11, b + 9, 22, a - b - 18); g.setLineDash([]); } }
    for (const q of S) { g.fillStyle = '#ffc60b'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.rect(track - 9, y(q.km) - 4, 18, 8); g.fill(); g.stroke(); }
    // plan in grey, what happened in ink or red
    const now = Math.min(t, L.end), clip = () => { g.save(); g.beginPath(); g.rect(l, 0, x(now) - l, H); g.clip(); };
    g.save(); g.beginPath(); g.rect(l, 0, W - l - 12, H); g.clip(); g.strokeStyle = '#9fb3a8'; g.lineWidth = 1.5; g.setLineDash([2, 4]);
    for (let i = 0; i < sim.n; i++) { g.beginPath(); for (let j = 0; j < sim.len(i); j++) { const k = S[w.node[sim.base[i] + j]].km; j ? g.lineTo(x(sim.schedA(i, j)), y(k)) : 0; j ? g.lineTo(x(sim.schedD(i, j)), y(k)) : g.moveTo(x(sim.schedD(i, j)), y(k)); } g.stroke(); } g.restore();
    clip(); g.lineCap = 'round'; const seg = (a, b, k1, k2, late) => { g.strokeStyle = late < 3 ? INK : shade(late * 1.6); g.lineWidth = late < 3 ? 2 : 3.4; g.beginPath(); g.moveTo(x(a), y(k1)); g.lineTo(x(b), y(k2)); g.stroke(); };
    const pos = [];
    for (let i = 0; i < sim.n; i++) {
      const o = sim.roff[i], n = sim.len(i); let at = null;
      if (sim.schedD(i, 0) < sim.D[o]) { seg(sim.schedD(i, 0), sim.D[o], S[w.node[sim.base[i]]].km, S[w.node[sim.base[i]]].km, sim.D[o] - sim.schedD(i, 0)); if (now >= sim.schedD(i, 0) && now < sim.D[o]) at = [S[w.node[sim.base[i]]].km, now - sim.schedD(i, 0)]; }
      for (let j = 0; j + 1 < n; j++) {
        const d = sim.D[o + j], a = sim.A[o + j + 1]; if (isNaN(a)) break; const k1 = S[w.node[sim.base[i] + j]].km, k2 = S[w.node[sim.base[i] + j + 1]].km, late = Math.max(d - sim.schedD(i, j), a - sim.schedA(i, j + 1));
        seg(d, a, k1, k2, late); if (now >= d && now <= a) at = [k1 + (k2 - k1) * (now - d) / (a - d || 1), late];
        const d2 = sim.D[o + j + 1]; if (j + 2 < n && d2 > a) { const l2 = Math.max(a - sim.schedA(i, j + 1), d2 - sim.schedD(i, j + 1)); seg(a, d2, k2, k2, l2); if (now > a && now < d2) at = [k2, l2]; }
      }
      if (at) pos.push([...at, w.node[sim.base[i]] === 0]);
    }
    g.restore();
    const ev = typeof L.events === 'function' ? L.events(s) : L.events; for (const e of ev) if (e.kind === 'section' && now > e.from) { g.fillStyle = 'rgba(216,31,42,.2)'; g.fillRect(x(e.from), y(S[e.id + 1].km), x(Math.min(now, e.to)) - x(e.from), y(S[e.id].km) - y(S[e.id + 1].km)); if (now < e.to) { g.strokeStyle = '#d81f2a'; g.lineWidth = 4; const m = (y(S[e.id].km) + y(S[e.id + 1].km)) / 2; g.beginPath(); g.moveTo(track - 9, m - 9); g.lineTo(track + 9, m + 9); g.moveTo(track + 9, m - 9); g.lineTo(track - 9, m + 9); g.stroke(); } }
    if (now < L.end) { g.fillStyle = INK; g.fillRect(x(now) - 1, 12, 2, H - 40); }
    for (const [k, late, up] of pos) { const col = late < 3 ? INK : shade(late * 1.6), py = y(k); if (now < L.end) { g.fillStyle = col; g.beginPath(); g.arc(x(now), py, 5, 0, 7); g.fill(); g.globalAlpha = 0.3; g.fillRect(track, py - 0.5, x(now) - track, 1); g.globalAlpha = 1; } g.fillStyle = col; g.strokeStyle = '#f4f8f4'; g.lineWidth = 2; g.beginPath(); g.moveTo(track, py + (up ? -14 : 14)); g.lineTo(track + 7, py + (up ? -5 : 5)); g.lineTo(track + 7, py + (up ? 11 : -11)); g.lineTo(track - 7, py + (up ? 11 : -11)); g.lineTo(track - 7, py + (up ? -5 : 5)); g.closePath(); g.stroke(); g.fill(); }
  };
  if (L.tap) { c.style.cursor = 'pointer'; c.addEventListener('click', e => { const r = c.getBoundingClientRect(), { y } = geo(r.width, r.height), yy = e.clientY - r.top, i = spec.stops.findIndex((q, k) => k + 1 < spec.stops.length && yy < y(q.km) && yy > y(spec.stops[k + 1].km)); if (i < 0) return; const n = s.d.reduce((a, b) => a + b, 0); if (s.d[i]) s.d[i] = 0; else if (n < L.tap) s.d[i] = 1; else return; t = 0; v.change(); });
    c.tabIndex = 0; c.setAttribute('role', 'group'); c.setAttribute('aria-label', 'Track with five stretches. Press 1 to 5 to double one.'); c.addEventListener('keydown', e => { const i = +e.key - 1; if (i >= 0 && i < 5) { if (s.d[i]) s.d[i] = 0; else if (s.d.reduce((a, b) => a + b, 0) < L.tap) s.d[i] = 1; v.change(); } }); }
  else { c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Time across, distance up. Each line is a train; red parts are late.'); }
  v.change(); v.go = x => { t = x; v.draw(); }; return v;
}

// The tipping point: every row a train, every column a moment, red for late.
function Crowd(c, L, s, tell) {
  let r, img, col = 0; const v = { on: false };
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', 'Each row is a train and time runs across. Red means late.');
  v.change = () => {
    const o = tip(s), { end, clears, exact, near } = o; r = o.r; const pic = document.createElement('canvas'); pic.width = r.steps; pic.height = r.n; const g = pic.getContext('2d'), d = g.createImageData(r.steps, r.n);
    for (let t = 0; t < r.steps; t++) for (let i = 0; i < r.n; i++) { const x = r.out[t * r.n + i], q = (i * r.steps + t) * 4, p = x < 1.5 ? [244, 248, 244] : x < 3 ? [250, 214, 214] : x < 6 ? [239, 112, 120] : x < 15 ? [216, 31, 42] : [109, 11, 44]; d.data.set([...p, 255], q); } g.putImageData(d, 0, 0); img = pic;
    tell([[end < 10 ? end.toFixed(1) : Math.round(end), 'min late at the end', clears], [near ? exact.toFixed(2) : '?', 'exact answer, endless network', null]], near); if (calm.matches) col = r.steps; v.draw();
  };
  v.seen = on => { v.on = on; }; v.step = dt => { if (col < r.steps) { col = Math.min(r.steps, col + dt * 110); v.draw(); } };
  v.draw = () => { const f = fit(c); if (!f || !r) return; const [g, W, H] = f; g.imageSmoothingEnabled = false; g.drawImage(img, 0, 0, Math.max(1, Math.floor(col)), r.n, 0, 0, W * Math.floor(col) / r.steps, H); };
  v.change(); v.go = () => { col = r.steps; v.draw(); }; return v;
}
