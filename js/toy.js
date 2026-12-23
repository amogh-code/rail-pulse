// Small railways for the lessons. They run on exactly the same engine as the map of India.
import { World, Sim } from './engine.js';

// stops: [{name, km}], double: per section, trains: [{cat, up, dep, pace, cushion, dwell, wait:{stop:min}, skip}]
export function toy({ stops, double, trains, links = [] }) {
  const p = { stations: stops.map((s, i) => [String(i), s.name, 0, s.km, 9]), sections: stops.slice(1).map((s, i) => [i, i + 1, s.km - stops[i].km, double[i] ? 1 : 0]), cats: [], hops: [], links, trains: [], off: [0], stop: [], arr: [], dep: [], dwell: [], run: [] };
  for (const q of trains) {
    const path = stops.map((_, i) => i); if (!q.up) path.reverse();
    let t = q.dep;
    path.forEach((s, i) => {
      const km = i + 1 < path.length ? Math.abs(stops[path[i + 1]].km - stops[s].km) : 0, least = i && i + 1 < path.length ? q.dwell ?? 2 : 0, stay = i ? Math.max(least, q.wait?.[s] ?? 0) : 0;
      p.stop.push(s); p.arr.push(t); t += stay; p.dep.push(t); p.dwell.push(least); p.run.push(km * q.pace); t += km * q.pace * (1 + (q.cushion || 0));
    });
    p.off.push(p.stop.length); p.trains.push(['', '', q.cat ?? 7, 1]);
  }
  return new World(p);
}

export function play(world, events, opt = {}) {
  const s = new Sim(world, world.trains.map((_, t) => ({ t, o: 0 })), { headway: 1, ...opt }).run(events);
  s.late = world.trains.map((_, i) => Math.max(0, s.finalLate(i)));
  s.total = s.late.reduce((a, b) => a + b, 0); s.caught = s.late.map((_, i) => i).filter(i => !isNaN(s.inf.t[i])).length;
  return s;
}

// Tipping point: many trains, each leaving as late as the latest of the K trains it waits for,
// less a cushion, plus a small random upset (average 1). See Moran et al., "Timeliness criticality".
export function rng(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function crowd({ n = 160, steps = 240, K = 2, B = 3, seed = 7 }) {
  const r = rng(seed), out = new Float32Array(n * steps); let a = new Float32Array(n), b = new Float32Array(n);
  for (let t = 0; t < steps; t++) {
    for (let i = 0; i < n; i++) { let m = 0; for (let k = 0; k < K; k++) m = Math.max(m, a[k ? Math.floor(r() * n) : i]); b[i] = Math.max(0, m - B) - Math.log(1 - r()); out[t * n + i] = b[i]; }
    [a, b] = [b, a];
  }
  const mean = t => { let s = 0; for (let i = 0; i < n; i++) s += out[t * n + i]; return s / n; };
  return { out, n, steps, mean, slope: (mean(steps - 1) - mean(steps >> 1)) / (steps - 1 - (steps >> 1)) };
}
// Exact tipping cushion for an endless network: B e^(1-B) = 1/K, the root above 1.
export function tipping(K) { let lo = 1, hi = 20; for (let i = 0; i < 80; i++) { const m = (lo + hi) / 2; m * Math.exp(1 - m) > 1 / K ? (lo = m) : (hi = m); } return lo; }
