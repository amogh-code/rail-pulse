// node tests/run.mjs
import assert from 'node:assert'; import fs from 'node:fs';
import { pack, india } from './data.mjs'; import { Sim } from '../js/engine.js';
import { realRuns, recorded, snapshot, score } from '../js/real.js'; import { crowd, tipping } from '../js/toy.js';
import { LESSONS, solve } from '../js/lessons.js';
const check = (name, f) => { const t = Date.now(), r = f(); console.log(`ok  ${name}${r ? `: ${r}` : ''}  (${Date.now() - t} ms)`); };
const W = india(), runs = W.day(2, 300, 2880), end = 3120;

check('a day with nothing stopped is exactly on time', () => {
  const s = new Sim(W, runs).run([], null, end); let late = 0; for (let i = 0; i < s.n; i++) if (s.finalLate(i) > 1) late++;
  assert.equal(late, 0); assert.equal(s.waits.length, 0); return `${s.n} runs, 0 late`;
});
check('stopping Howrah spreads, and every late train traces back to it', () => {
  const id = W.stations.findIndex(s => s.code === 'HWH'), s = new Sim(W, runs).run([{ kind: 'station', id, from: 480, to: 600 }], null, end); let n = 0, deep = 0;
  for (let i = 0; i < s.n; i++) { if (isNaN(s.inf.t[i])) { assert(s.finalLate(i) < 3.01, 'late but not counted'); continue; } n++; deep = Math.max(deep, s.inf.gen[i]); let q = i, k = 0; while (s.inf.parent[q] >= 0) { q = s.inf.parent[q]; assert(++k < 100, 'loop'); } }
  assert(n > 100); return `${n} trains, ${deep} handovers`;
});
check('trains never leave early, never arrive before they leave', () => {
  const s = new Sim(W, runs).run([{ kind: 'fog', lon: 80, lat: 27.2, km: 420, from: 300, to: 660, slow: 0.8 }], null, end);
  for (let i = 0; i < s.n; i++) for (let j = 0; j + 1 < s.len(i); j++) { const d = s.D[s.roff[i] + j], a = s.A[s.roff[i] + j + 1]; if (d === d) assert(d > s.schedD(i, j) - 0.02); if (a === a) assert(a >= d - 0.02); }
});
check('hunt answers match the engine', () => {
  const p = JSON.parse(fs.readFileSync(new URL('../data/pressure.json', import.meta.url)));
  for (const [id, n] of [p[0], p[1], p[40]]) { const s = new Sim(W, runs).run([{ kind: 'station', id, from: 480, to: 600 }], null, end); assert.equal(s.inf.t.filter(x => !isNaN(x)).length, n); }
  return `${W.stations[p[0][0]].name} ${p[0][1]}`;
});
for (const date of ['2026-12-08', '2026-12-17']) check(`real day ${date} from 06:00`, () => {
  const day = pack(date + '.bin.gz'), R = realRuns(W, day), snap = snapshot(W, day, R, 360), s = new Sim(W, R.runs, { friction: true }).run([], snap, 1560), c = score(W, day, R, snap, s), sum = a => a.reduce((x, y) => x + y), n = sum(c.n);
  const rec = recorded(W, day, R); for (let i = 0; i < R.runs.length; i++) for (let j = s.roff[i] + 1; j < s.roff[i + 1]; j++) if (rec.A[j] === rec.A[j] && rec.D[j - 1] === rec.D[j - 1]) assert(rec.A[j] >= rec.D[j - 1] - 0.02);
  assert(sum(c.sim) < sum(c.same) && sum(c.same) < sum(c.zero)); return `model ${(sum(c.sim) / n).toFixed(1)}, stays as late ${(sum(c.same) / n).toFixed(1)}, timetable ${(sum(c.zero) / n).toFixed(1)} min off`;
});
for (const L of LESSONS) check(`lesson "${L.head}" starts red and can be solved`, () => solve(L));
check('tipping point matches the exact answer', () => { assert(Math.abs(tipping(2) - 2.678) < 0.001); assert(crowd({ K: 2, B: 2 }).slope > 0.2); assert(Math.abs(crowd({ K: 2, B: 3 }).slope) < 0.02); });
