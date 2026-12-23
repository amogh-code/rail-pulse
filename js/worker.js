// The simulation runs here so the map never stutters.
import { loadPack, unpackTimes } from './pack.js';
import { World, Sim } from './engine.js';
import { realRuns, recorded, snapshot, score } from './real.js';

let world, day, dayRuns;
const ready = loadPack(new URL('../data/india.bin.gz', import.meta.url)).then(p => { world = new World(unpackTimes(p)); });
const pick = s => ({ A: s.A, D: s.D, done: s.done, inf: s.inf });
const buffers = r => [r.A.buffer, r.D.buffer, r.done.buffer, r.inf.t.buffer, r.inf.node.buffer, r.inf.parent.buffer, r.inf.why.buffer, r.inf.gen.buffer];

onmessage = async ({ data: m }) => {
  try {
    await ready;
    if (m.type === 'day') {
      const s = new Sim(world, world.day(m.weekday, m.from, m.to), m.opt).run(m.events, null, m.to + 240);
      const r = pick(s); postMessage({ id: m.id, ...r }, buffers(r));
    } else if (m.type === 'real') {
      if (day?.date !== m.date) { day = await loadPack(new URL(`../data/${m.date}.bin.gz`, import.meta.url)); day.date = m.date; dayRuns = realRuns(world, day); day.rec = recorded(world, day, dayRuns); }
      const snap = snapshot(world, day, dayRuns, m.at), s = new Sim(world, dayRuns.runs, { friction: true }).run([], snap, m.at + 1200), c = score(world, day, dayRuns, snap, s), sum = a => a.reduce((x, y) => x + y, 0), n = sum(c.n);
      // Up to the chosen hour the model's map shows the record; after it, the model alone.
      const A = s.A.slice(), D = s.D.slice(), R = day.rec;
      for (let i = 0; i < s.n; i++) { const o = s.roff[i], stop = snap.arrived[i] === 2 ? s.len(i) - 1 : snap.pos[i], end = snap.arrived[i] === 1 || snap.arrived[i] === 2; for (let j = 0; j <= stop; j++) { if (j < stop || end) A[o + j] = R.A[o + j]; if (j < stop || snap.arrived[i] === 2) D[o + j] = R.D[o + j]; } if (snap.pos[i] < 0) for (let q = o; q < s.roff[i + 1]; q++) A[q] = D[q] = NaN; if (stop > 0 && isNaN(A[o + stop])) A[o + stop] = R.A[o + stop]; }
      const rA = R.A.slice(), rD = R.D.slice();
      postMessage({ id: m.id, runs: dayRuns.runs, model: { A, D }, real: { A: rA, D: rD }, score: { n, model: sum(c.sim) / n, same: sum(c.same) / n, timetable: sum(c.zero) / n } }, [A.buffer, D.buffer, rA.buffer, rD.buffer]);
    }
  } catch (e) { postMessage({ id: m.id, error: String(e.message || e) }); }
};
