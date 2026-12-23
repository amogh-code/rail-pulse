// Real recorded days: what was known at a given moment, and how a forecast from that moment compares.
import { Sim } from './engine.js';
export const MISSING = 32767;

export function realRuns(world, day) {
  const runs = [], at = []; let c = 0;
  for (let i = 0; i < day.train.length; i++) { const t = day.train[i]; runs.push({ t, o: day.day[i] }); at.push(c); c += world.off[t + 1] - world.off[t]; }
  return { runs, at };
}

// The situation at time T: each train's last report up to then, nothing later.
export function snapshot(world, day, R, T) {
  const n = R.runs.length, pos = new Int32Array(n).fill(-1), when = new Float32Array(n), arrived = new Uint8Array(n), known = new Float32Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    const { t, o } = R.runs[i], b = world.off[t], m = world.off[t + 1] - b, c = R.at[i], sh = -1440 * o;
    let s = -1, dep = false;
    for (let k = m - 1; k >= 0 && s < 0; k--) {
      const d = day.dd[c + k], a = day.ad[c + k];
      if (k < m - 1 && d !== MISSING && world.dep[b + k] + sh + d <= T) { s = k; dep = true; }
      else if (k > 0 && a !== MISSING && world.arr[b + k] + sh + a <= T) s = k;
    }
    const sd0 = world.dep[b] + sh;
    if (s < 0) {
      pos[i] = 0; const d0 = day.dd[c];
      if (sd0 >= T) { when[i] = sd0; known[i] = 0; }
      else if (d0 !== MISSING) { when[i] = T; known[i] = T - sd0; }
      else when[i] = sd0;
      continue;
    }
    if (s === m - 1) { pos[i] = 0; arrived[i] = 2; when[i] = world.arr[b + s] + sh + day.ad[c + s]; known[i] = day.ad[c + s]; continue; }
    // stop index -> position along the full route
    let q = world.noff[t]; while (world.sx[q] !== b + s) q++;
    pos[i] = q - world.noff[t];
    if (dep) {
      const late = day.dd[c + s], next = world.arr[b + s + 1] + sh, need = T - world.run_[b + s];
      when[i] = Math.max(world.dep[b + s] + sh + late, Math.min(need, T));
      known[i] = Math.max(late, T - next);
    } else {
      arrived[i] = 1; when[i] = world.arr[b + s] + sh + day.ad[c + s];
      known[i] = Math.max(day.ad[c + s], T - (world.dep[b + s] + sh));
    }
  }
  return { pos, at: when, arrived, known, now: T };
}

// Compare a finished simulation with what was recorded after T. Early arrivals count as on time.
export function score(world, day, R, snap, sim, horizon = 600, bin = 120) {
  const T = snap.now, nb = Math.ceil(horizon / bin), out = { n: new Float64Array(nb), sim: new Float64Array(nb), same: new Float64Array(nb), zero: new Float64Array(nb), pairs: [] };
  for (let i = 0; i < R.runs.length; i++) {
    if (isNaN(snap.known[i]) || snap.arrived[i] === 2) continue;
    const { t, o } = R.runs[i], b = world.noff[t], sh = -1440 * o, c = R.at[i], s0 = world.off[t];
    for (let j = snap.pos[i] + 1, L = world.noff[t + 1] - b; j < L; j++) {
      const s = world.sx[b + j]; if (s < 0) continue;
      const a = day.ad[c + s - s0]; if (a === MISSING) continue;
      const real = world.arr[s] + sh + a; if (real <= T) continue;
      const h = Math.floor((world.arr[s] + sh + Math.max(0, snap.known[i]) - T) / bin); if (h < 0 || h >= nb) continue;
      const p = sim.A[sim.roff[i] + j]; if (isNaN(p)) continue;
      const pl = Math.max(0, p - world.arr[s] - sh), rl = Math.max(0, a), kl = Math.max(0, snap.known[i]);
      out.n[h]++; out.sim[h] += Math.abs(pl - rl); out.same[h] += Math.abs(kl - rl); out.zero[h] += rl;
      if (out.keep) out.pairs.push([i, s, rl, pl, kl]);
    }
  }
  return out;
}
export function forecast(world, day, R, T, opt, until = 1500) { const snap = snapshot(world, day, R, T); return { snap, sim: new Sim(world, R.runs, opt).run([], snap, until) }; }

// The day as it was recorded, laid out like a simulation. Between two reports, lateness is taken to change evenly.
export function recorded(world, day, R) {
  const n = R.runs.length, roff = new Uint32Array(n + 1); let c = 0; R.runs.forEach(({ t }, i) => { roff[i] = c; c += world.noff[t + 1] - world.noff[t]; }); roff[n] = c;
  const A = new Float32Array(c).fill(NaN), D = new Float32Array(c).fill(NaN);
  for (let i = 0; i < n; i++) {
    const { t, o } = R.runs[i], b = world.noff[t], L = world.noff[t + 1] - b, sh = -1440 * o, s0 = world.off[t], at = R.at[i], rep = [];
    for (let j = 0; j < L; j++) { const s = world.sx[b + j]; if (s < 0) continue; const a = day.ad[at + s - s0], d = day.dd[at + s - s0]; if (a !== MISSING && j > 0) rep.push([j, 0, world.na[b + j], a]); if (d !== MISSING && j < L - 1) rep.push([j, 1, world.nd[b + j], d]); }
    if (rep.length < 2) continue;
    let last = -Infinity;
    const put = (j, k, x) => { x = Math.max(x, last); last = x; (k ? D : A)[roff[i] + j] = x; };
    for (let q = 0; q + 1 < rep.length; q++) {
      const [j1, k1, t1, l1] = rep[q], [j2, k2, t2, l2] = rep[q + 1], lerp = x => l1 + (l2 - l1) * (t2 > t1 ? (x - t1) / (t2 - t1) : 1);
      if (!q) put(j1, k1, t1 + sh + l1);
      for (let j = j1; j <= j2; j++) for (const k of [0, 1]) { if ((j === j1 && k <= k1) || (j === j2 && k >= k2)) continue; const x = k ? world.nd[b + j] : world.na[b + j]; put(j, k, x + sh + lerp(x)); }
      put(j2, k2, t2 + sh + l2);
    }
    const e = rep[rep.length - 1]; if (e[1] === 0) D[roff[i] + e[0]] = A[roff[i] + e[0]];
  }
  return { A, D };
}
