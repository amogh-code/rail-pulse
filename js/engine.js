// The railway, one train at a time. Every train follows its timetable; it loses time only when something
// is in its way, and wins it back only as fast as real trains on that stretch have been seen to.
// No learning, no guessing: a queue of events in time order.

export const WHY = { STOP: 0, FOLLOW: 1, CROSS: 2, TRAINSET: 3, PLATFORM: 4, GIVEWAY: 5, SLOW: 6 };
export const SOURCE = -2;          // "caused by the disruption itself"
const NONE = -1, HIT = 3;          // a train counts as caught once it is 3 minutes late

export const DEFAULTS = { headway: 0.5, turn: 15, giveWay: true, friction: false, platforms: true, trainsets: true, crossing: true, following: true, slack: 1 };

// Rank for right of way: premium trains, then expresses, then locals.
export const RANK = [0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2];

export class World {
  constructor(p) {
    this.stations = p.stations.map(([code, name, lon, lat, plat], id) => ({ id, code, name, lon, lat, plat }));
    this.outline = p.outline || [];
    this.cats = p.cats;
    this.trains = p.trains.map(([num, name, cat, mask], id) => ({ id, num, name, cat, mask }));
    this.links = p.links;
    const nS = this.stations.length, m = p.sections.length;
    this.nSec = m;
    this.sa = new Uint16Array(m); this.sb = new Uint16Array(m); this.km = new Float32Array(m); this.dbl = new Uint8Array(m);
    const dir = new Map();
    p.sections.forEach(([a, b, km, d], k) => {
      this.sa[k] = a; this.sb[k] = b; this.km[k] = km; this.dbl[k] = d;
      dir.set(a * 65536 + b, 2 * k); dir.set(b * 65536 + a, 2 * k + 1);
    });
    this.dir = dir;
    this.into = Array.from({ length: nS }, () => []);
    for (let k = 0; k < m; k++) { this.into[this.sb[k]].push(2 * k); this.into[this.sa[k]].push(2 * k + 1); }
    const via = new Map();
    for (const [a, b, ...x] of p.hops) { via.set(a * 65536 + b, x); if (!via.has(b * 65536 + a)) via.set(b * 65536 + a, x.slice().reverse()); }

    // Lay every timetable out over every station it passes, not only the ones it calls at.
    const nT = this.trains.length, off = p.off;
    this.off = off; this.stop = p.stop; this.arr = p.arr; this.dep = p.dep;
    const noff = new Uint32Array(nT + 1), node = [], na = [], nd = [], rm = [], dm = [], sx = [], es = [];
    for (let t = 0; t < nT; t++) {
      noff[t] = node.length;
      for (let i = off[t]; i < off[t + 1]; i++) {
        const last = i === off[t + 1] - 1;
        node.push(p.stop[i]); na.push(p.arr[i]); nd.push(p.dep[i]); sx.push(i); dm.push(p.dwell[i]);
        if (last) { rm.push(0); es.push(-1); break; }
        const a = p.stop[i], b = p.stop[i + 1], mid = dir.has(a * 65536 + b) ? [] : via.get(a * 65536 + b) || [];
        const chain = [a, ...mid, b], d = [];
        let tot = 0;
        for (let q = 0; q + 1 < chain.length; q++) { const e = dir.get(chain[q] * 65536 + chain[q + 1]); const l = this.km[e >> 1] + 0.4; d.push([e, l]); tot += l; }
        const S = p.arr[i + 1] - p.dep[i], M = p.run[i];
        let c = 0;
        d.forEach(([e, l], q) => {
          if (q) { const x = p.dep[i] + S * c / tot; node.push(chain[q]); na.push(x); nd.push(x); sx.push(-1); dm.push(0); }
          rm.push(M * l / tot); es.push(e); c += l;
        });
      }
    }
    noff[nT] = node.length; this.run_ = p.run;
    this.noff = noff; this.node = Uint16Array.from(node); this.na = Float32Array.from(na); this.nd = Float32Array.from(nd);
    this.rm = Float32Array.from(rm); this.dm = Float32Array.from(dm); this.sx = Int32Array.from(sx); this.es = Int32Array.from(es);

    // Safe gap on each section, from its usual running time.
    const sum = new Float32Array(m), cnt = new Uint16Array(m);
    for (let q = 0; q < es.length; q++) if (es[q] >= 0) { sum[es[q] >> 1] += rm[q]; cnt[es[q] >> 1]++; }
    this.gap = new Float32Array(m); this.room = new Uint8Array(m); this.daily = cnt;
    for (let k = 0; k < m; k++) {
      const r = cnt[k] ? sum[k] / cnt[k] : this.km[k];
      this.gap[k] = this.dbl[k] ? Math.min(9, Math.max(3, 0.45 * r + 2)) : 3;
      this.room[k] = this.dbl[k] ? Math.max(1, Math.floor(r / this.gap[k]) + 1) : 1;
    }
  }

  // All runs alive between t0 and t1 (minutes from midnight) on a weekday, 0 = Monday.
  day(weekday, t0 = 0, t1 = 2880) {
    const runs = [];
    for (let t = 0; t < this.trains.length; t++) {
      const m = this.trains[t].mask, first = this.dep[this.off[t]], last = this.arr[this.off[t + 1] - 1];
      for (let o = -1; o <= 3; o++) {
        if (!(m >> (((weekday - o) % 7) + 7) % 7 & 1)) continue;
        if (last - o * 1440 < t0 || first - o * 1440 > t1) continue;
        runs.push({ t, o });
      }
    }
    return runs;
  }
}

export class Sim {
  constructor(world, runs, opt = {}) {
    const w = this.w = world, n = runs.length;
    this.opt = { ...DEFAULTS, ...opt };
    this.runs = runs; this.n = n;
    this.train = new Uint16Array(n); this.shift = new Float32Array(n);
    this.roff = new Uint32Array(n + 1); this.base = new Uint32Array(n);
    let c = 0;
    for (let i = 0; i < n; i++) {
      const t = runs[i].t; this.train[i] = t; this.shift[i] = -1440 * runs[i].o; this.base[i] = w.noff[t];
      this.roff[i] = c; c += w.noff[t + 1] - w.noff[t];
    }
    this.roff[n] = c;
    // Which run brings the coaches for which.
    this.feeder = new Int32Array(n).fill(NONE);
    const by = new Map();
    for (let i = 0; i < n; i++) { const t = this.train[i]; if (!by.has(t)) by.set(t, []); by.get(t).push(i); }
    for (const [a, b, gap] of w.links) {
      const A = by.get(a), B = by.get(b); if (!A || !B) continue;
      for (const i of B) {
        const D = w.dep[w.off[b]] + this.shift[i]; let best = NONE, err = 61;
        for (const j of A) { const g = Math.abs(D - (w.arr[w.off[a + 1] - 1] + this.shift[j]) - gap); if (g < err) { err = g; best = j; } }
        this.feeder[i] = best;
      }
    }
    this.A = new Float32Array(c); this.D = new Float32Array(c);
  }

  len(i) { return this.roff[i + 1] - this.roff[i]; }
  schedA(i, j) { return this.w.na[this.base[i] + j] + this.shift[i]; }
  schedD(i, j) { return this.w.nd[this.base[i] + j] + this.shift[i]; }

  // events: [{kind:'station',id,from,to} | {kind:'section',id,from,to} | {kind:'fog',lon,lat,km,from,to,slow} | {kind:'train',run,node,min}]
  // start: optional {pos:Int32Array, at:Float32Array, arrived:Uint8Array} to begin from a known situation.
  run(events = [], start = null, tEnd = 4320) {
    const w = this.w, o = this.opt, n = this.n, { A, D } = this;
    const nS = w.stations.length, m = w.nSec;
    A.fill(NaN); D.fill(NaN);
    const blockN = new Map(), blockS = new Map(), fog = [], hold = new Map();
    for (const e of events) {
      if (e.kind === 'station') (blockN.get(e.id) || blockN.set(e.id, []).get(e.id)).push(e);
      else if (e.kind === 'section') (blockS.get(e.id) || blockS.set(e.id, []).get(e.id)).push(e);
      else if (e.kind === 'fog') { const s = new Uint8Array(nS); const cos = Math.cos(e.lat * Math.PI / 180); w.stations.forEach((q, i) => { s[i] = Math.hypot((q.lon - e.lon) * cos, q.lat - e.lat) * 111 < e.km ? 1 : 0; }); fog.push({ ...e, s }); }
      else if (e.kind === 'train') hold.set(e.run * 4096 + e.node, e.min);
    }
    const rank = new Uint8Array(n); for (let i = 0; i < n; i++) rank[i] = RANK[w.trains[this.train[i]].cat];
    const pos = new Int32Array(n), moving = new Uint8Array(n), eta = new Float32Array(n), ready = new Float32Array(n), done = new Float32Array(n).fill(NaN);
    const inside = Array.from({ length: 2 * m }, () => []), lastIn = new Float64Array(2 * m).fill(-1e9), lastInRun = new Int32Array(2 * m).fill(NONE), lastInS = new Float32Array(2 * m), lastOutS = new Float32Array(2 * m);
    const lastOut = new Float64Array(2 * m).fill(-1e9), lastOutRun = new Int32Array(2 * m).fill(NONE);
    const waitSec = new Map(), waitEnd = new Map(), occ = new Int16Array(nS), lastOcc = new Int32Array(nS).fill(NONE);
    const segT = new Float32Array(n).fill(NaN), segC = new Int32Array(n), segW = new Uint8Array(n), bestD = new Float32Array(n), bestC = new Int32Array(n), bestW = new Uint8Array(n);
    const lastC = new Int32Array(n).fill(SOURCE), lastW = new Uint8Array(n);
    this.waits = [];
    const inf = this.inf = { t: new Float32Array(n).fill(NaN), node: new Int32Array(n).fill(-1), parent: new Int32Array(n).fill(NONE), why: new Uint8Array(n), gen: new Uint8Array(n) };
    this.done = done; this.fogRuns = 0;

    // heap of (key, run)
    let hs = 0; let hk = new Float64Array(n + 16), hv = new Int32Array(n + 16);
    const push = (t, i) => {
      const key = Math.round(t * 60) * 1e5 + rank[i] * 2e4 + Math.min(19999, Math.max(0, ready[i] + 6000));
      if (hs >= hk.length) { const a = new Float64Array(hs * 2); a.set(hk); hk = a; const b = new Int32Array(hs * 2); b.set(hv); hv = b; }
      let q = hs++;
      while (q) { const p = (q - 1) >> 1; if (hk[p] <= key) break; hk[q] = hk[p]; hv[q] = hv[p]; q = p; }
      hk[q] = key; hv[q] = i;
    };
    const pop = () => {
      const r = hv[0], k = hk[--hs], v = hv[hs]; let q = 0;
      for (;;) { let c = 2 * q + 1; if (c >= hs) break; if (c + 1 < hs && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[q] = hk[c]; hv[q] = hv[c]; q = c; }
      hk[q] = k; hv[q] = v; return r;
    };
    const wait = (i, t, until, cause, why) => { segT[i] = t; segC[i] = cause; segW[i] = why; if (until !== null) push(until, i); };
    const parkSec = (k, i) => { const l = waitSec.get(k); if (l) l.push(i); else waitSec.set(k, [i]); };
    const catchIt = (i, j, t, late, cause, why) => {
      if (!isNaN(inf.t[i]) || late < HIT) return;
      inf.t[i] = t; inf.node[i] = j; inf.why[i] = why;
      const p = cause >= 0 && !isNaN(inf.t[cause]) ? cause : SOURCE;
      inf.parent[i] = p; inf.gen[i] = p === SOURCE ? 1 : Math.min(250, inf.gen[p] + 1);
    };
    const settle = (i, j, t, late) => {
      // While it waits its lateness grows a minute a minute, so it was caught when that passed three.
      if (bestD[i] > 0.5) { this.waits.push([i, j, bestD[i], bestC[i], bestW[i], t]); catchIt(i, j, Math.min(t, t - late + HIT), late, bestC[i], bestW[i]); lastC[i] = bestC[i]; lastW[i] = bestW[i]; }
      else if (late >= HIT) catchIt(i, j, t, late, lastC[i], lastW[i]);     // many small holds add up too
      bestD[i] = 0;
    };

    for (let i = 0; i < n; i++) {
      let t;
      if (start && start.pos[i] < 0) { continue; }
      if (start) {
        pos[i] = start.pos[i]; const j = pos[i];
        if (start.arrived[i] === 2) { done[i] = start.at[i]; continue; }
        t = start.at[i];
        if (start.arrived[i]) { t = Math.max(t + w.dm[this.base[i] + j], this.schedD(i, j), start.now); A[this.roff[i] + j] = start.at[i]; }
      } else t = this.schedD(i, 0);
      ready[i] = t; push(t, i);
      if (pos[i] > 0 && w.sx[this.base[i] + pos[i]] >= 0) occ[w.node[this.base[i] + pos[i]]]++;
    }
    const conflictOK = (i, ji, q, jq) => {     // the timetable itself already has them there together
      const a1 = this.schedD(i, ji), a2 = this.schedA(i, ji + 1), b1 = this.schedD(q, jq), b2 = this.schedA(q, jq + 1);
      return a1 < b2 + 0.5 && b1 < a2 + 0.5;
    };
    const dwell = q => o.friction ? w.dm[q] : Math.min(w.dm[q], w.nd[q] - w.na[q]);
    let count = 0;
    while (hs) {
      const t = Math.floor(hk[0] / 1e5) / 60; const i = pop(); count++;
      if (t > tEnd) break;
      if (!isNaN(segT[i])) { const d = t - segT[i]; if (d > bestD[i]) { bestD[i] = d; bestC[i] = segC[i]; bestW[i] = segW[i]; } segT[i] = NaN; }
      const b = this.base[i], j = pos[i], q = b + j, u = w.node[q], e = w.es[q], k = e >> 1;

      if (!moving[i]) {
        // ---- wants to leave station u onto section e
        let until = 0;
        const bn = blockN.get(u); if (bn) for (const x of bn) if (t >= x.from && t < x.to) until = Math.max(until, x.to);
        const v = w.node[q + 1], bv = blockN.get(v); if (bv) for (const x of bv) if (t >= x.from && t < x.to) until = Math.max(until, x.to);
        const bs = blockS.get(k); if (bs) for (const x of bs) if (t >= x.from && t < x.to) until = Math.max(until, x.to);
        if (until) { wait(i, t, until, SOURCE, WHY.STOP); continue; }
        const h0 = hold.get(i * 4096 + j); if (h0) { hold.delete(i * 4096 + j); wait(i, t, t + h0, SOURCE, WHY.STOP); continue; }
        if (j === 0 && o.trainsets && this.feeder[i] >= 0) {
          const f = this.feeder[i];
          if (isNaN(done[f])) { if (!(start && start.pos[f] < 0)) { const l = waitEnd.get(f); if (l) l.push(i); else waitEnd.set(f, [i]); wait(i, t, null, f, WHY.TRAINSET); continue; } }
          else { const need = done[f] + Math.min(o.turn, this.schedD(i, 0) - this.schedA(f, this.len(f) - 1)); if (t < need - 0.01) { wait(i, t, need, f, WHY.TRAINSET); continue; } }
        }
        let g = w.gap[k] * o.headway;
        if (o.following && lastInRun[e] >= 0) {
          const p = lastInRun[e], sg = this.schedD(i, j) - lastInS[e], gg = Math.min(g, Math.abs(sg));
          if (t < lastIn[e] + gg - 0.01) { wait(i, t, lastIn[e] + gg, p, WHY.FOLLOW); continue; }
        }
        let stuck = false;
        if (!w.dbl[k] && o.crossing) for (const p of inside[e ^ 1]) if (!conflictOK(i, j, p, pos[p])) { parkSec(k, i); wait(i, t, null, p, WHY.CROSS); stuck = true; break; }
        if (stuck) continue;
        if (o.following && inside[e].length >= w.room[k]) {
          const p = inside[e][0];
          if (!conflictOK(i, j, p, pos[p])) { parkSec(k, i); wait(i, t, null, p, WHY.FOLLOW); continue; }
        }
        if (o.giveWay && rank[i] > 0 && t > this.schedD(i, j) - 0.01) {
          let tq = 0, who = -1;
          for (const f of w.into[u]) for (const p of inside[f]) {
            if (rank[p] >= rank[i]) continue;
            const qp = this.base[p] + pos[p] + 1; if (w.es[qp] !== e) continue;
            const lateI = t - this.schedD(i, j), out = Math.max(eta[p] + dwell(qp), this.schedD(p, pos[p] + 1));
            const lateP = out - this.schedD(p, pos[p] + 1);
            if (lateI < 1 && lateP < 1) continue;
            if (out > t && out + w.rm[qp] < t + w.rm[q] + g && out - t < 15 && out > tq) { tq = out; who = p; }
          }
          if (who >= 0) { wait(i, t, tq + 1, who, WHY.GIVEWAY); continue; }
        }
        // ---- clear: go
        const late = t - this.schedD(i, j);
        settle(i, j, t, late);
        D[this.roff[i] + j] = t; if (isNaN(A[this.roff[i] + j])) A[this.roff[i] + j] = j ? t : t;
        if (j > 0 && w.sx[q] >= 0 && occ[u] > 0) occ[u]--;
        let r = w.rm[q]; const slackR = this.schedA(i, j + 1) - this.schedD(i, j); if (!o.friction && r > slackR * 0.98) r = slackR * 0.98;
        r = slackR - (slackR - r) * o.slack; if (r < 0) r = 0;
        let slow = 0;
        for (const x of fog) if ((x.s[u] || x.s[v]) && t >= x.from && t < x.to) slow = Math.max(slow, x.slow);
        if (slow) { r = slackR * (1 + slow); }
        let a = Math.max(t + r, this.schedA(i, j + 1));
        const p = inside[e].length ? inside[e][inside[e].length - 1] : -1, free = a;
        if (p >= 0 && o.following) {
          // Overtaking between stations happens only where the timetable already has it.
          const inOrder = this.schedD(i, j) >= this.schedD(p, pos[p]) - 0.01, sg = this.schedA(i, j + 1) - this.schedA(p, pos[p] + 1);
          if (!inOrder) a = Math.max(a, eta[p] + Math.min(g, Math.abs(sg))); else if (sg > -0.01) a = Math.max(a, eta[p] + Math.min(g, sg));
        }
        if (a > free + 0.01) { lastC[i] = p; lastW[i] = WHY.FOLLOW; catchIt(i, j, a, a - this.schedA(i, j + 1), p, WHY.FOLLOW); }
        if (slow) catchIt(i, j, a, a - this.schedA(i, j + 1), SOURCE, WHY.SLOW);
        eta[i] = a; inside[e].push(i); lastIn[e] = t; lastInRun[e] = i; lastInS[e] = this.schedD(i, j); moving[i] = 1; ready[i] = a; push(a, i);
      } else {
        // ---- wants to enter station v
        const v = w.node[q + 1], l = inside[e];
        if (o.following && l[0] !== i) {
          const at = l.indexOf(i), p = l[at - 1];
          const over = this.schedD(p, pos[p]) <= this.schedD(i, j) + 0.01 && this.schedA(p, pos[p] + 1) > this.schedA(i, j + 1);
          if (!over) { parkSec(k, i); wait(i, t, null, p, WHY.FOLLOW); continue; }
        }
        if (o.following && lastOutRun[e] >= 0) {
          const p = lastOutRun[e], sg = this.schedA(i, j + 1) - lastOutS[e], gg = Math.min(w.gap[k] * o.headway, Math.abs(sg));
          if (t < lastOut[e] + gg - 0.01) { wait(i, t, lastOut[e] + gg, p, WHY.FOLLOW); continue; }
        }
        const isStop = w.sx[q + 1] >= 0, lastNode = j + 2 >= this.len(i), cap = w.stations[v].plat;
        if (o.platforms && isStop && !lastNode && cap >= 3 && w.dbl[k] && occ[v] >= cap + 1 && t - ready[i] < 40 && t - this.schedA(i, j + 1) > 1) { wait(i, t, t + 2, lastOcc[v], WHY.PLATFORM); continue; }
        const late = t - this.schedA(i, j + 1);
        pos[i] = j + 1; settle(i, j + 1, t, late);
        A[this.roff[i] + j + 1] = t; moving[i] = 0;
        l.splice(l.indexOf(i), 1); lastOut[e] = t; lastOutRun[e] = i; lastOutS[e] = this.schedA(i, j + 1);
        const ws = waitSec.get(k); if (ws) { waitSec.delete(k); for (const x of ws) push(t, x); }
        if (lastNode) {
          done[i] = t; D[this.roff[i] + j + 1] = t;
          const we = waitEnd.get(i); if (we) { waitEnd.delete(i); for (const x of we) push(t, x); }
          continue;
        }
        if (isStop) { occ[v]++; lastOcc[v] = i; }
        ready[i] = isStop ? Math.max(t + dwell(q + 1), this.schedD(i, j + 1)) : t;
        push(ready[i], i);
      }
    }
    this.count = count;
    return this;
  }

  // How late is run i when it finishes (or as far as it got)?
  finalLate(i) { const n = this.len(i); if (!isNaN(this.done[i])) return this.done[i] - this.schedA(i, n - 1); for (let j = n - 1; j >= 0; j--) if (!isNaN(this.D[this.roff[i] + j])) return this.D[this.roff[i] + j] - this.schedD(i, j); return 0; }
}
