// Draws the network and every moving train on a canvas. Knows nothing about controls.
const K = Math.cos(23 * Math.PI / 180), LATE = [3, 15, 60];
export const INK = '#12211c', RAMP = ['#ef7078', '#d81f2a', '#6d0b2c'];
export const shade = m => (m >= 60 ? RAMP[2] : m >= 15 ? RAMP[1] : RAMP[0]);
const LABELS = ['NDLS', 'HWH', 'CSMT', 'MAS', 'SBC', 'CNB', 'NGP', 'ADI', 'JP', 'PNBE', 'GHY', 'BZA', 'TVC', 'BPL', 'SC', 'JAT', 'BBS', 'JU', 'MAO', 'VSKP', 'LKO', 'MDU', 'PUNE', 'R', 'ASR', 'DBRG'];
const SIDE = { SBC: 'l', SC: 'l', BZA: 'r', NDLS: 'l', CSMT: 'l', PUNE: 'r', MAO: 'l', JP: 'l', ADI: 'l', JU: 'l', TVC: 'l', LKO: 'l' };

export class RailMap {
  constructor(canvas, world, { pad = [20, 20, 20, 20], labels = true, levels = LATE } = {}) {
    this.lv = levels;
    this.c = canvas; this.w = world; this.pad = pad; this.labels = labels;
    this.X = Float32Array.from(world.stations, s => s.lon * K); this.Y = Float32Array.from(world.stations, s => -s.lat);
    this.base = document.createElement('canvas'); this.stain = document.createElement('canvas');
    this.zoom = 1; this.ox = 0; this.oy = 0; this.marks = [];
    this.big = LABELS.map(c => world.stations.findIndex(s => s.code === c)).filter(i => i >= 0);
    this.resize();
  }
  resize() {
    const r = this.c.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
    this.dpr = d; this.W = Math.max(50, r.width); this.H = Math.max(50, r.height);
    for (const c of [this.c, this.base, this.stain]) { c.width = this.W * d; c.height = this.H * d; }
    const [t, ri, b, l] = this.pad, w = (97.6 - 68) * K, h = 37.3 - 6.6;
    this.fit = Math.min((this.W - l - ri) / w, (this.H - t - b) / h);
    this.fx = l + (this.W - l - ri) / 2 - (68 + 97.6) / 2 * K * this.fit; this.fy = t + (this.H - t - b) / 2 + (6.6 + 37.3) / 2 * this.fit;
    this.view();
  }
  view() { this.s = this.fit * this.zoom; this.tx = this.fx * this.zoom + this.ox; this.ty = this.fy * this.zoom + this.oy; this.paintBase(); this.restain(); }
  px(i) { return this.X[i] * this.s + this.tx; }
  py(i) { return this.Y[i] * this.s + this.ty; }
  zoomAt(x, y, f) {
    const z = Math.min(40, Math.max(1, this.zoom * f)); f = z / this.zoom;
    this.ox = x - (x - this.ox) * f; this.oy = y - (y - this.oy) * f; this.zoom = z; if (z === 1) this.ox = this.oy = 0; this.view();
  }
  pan(dx, dy) { if (this.zoom === 1) return; this.ox += dx; this.oy += dy; this.view(); }
  focus(ids, most = 6) {
    let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
    for (const i of ids) { a = Math.min(a, this.X[i]); b = Math.max(b, this.X[i]); c = Math.min(c, this.Y[i]); d = Math.max(d, this.Y[i]); }
    const [t, r, bo, l] = this.pad, W = this.W - l - r, H = this.H - t - bo;
    this.zoom = Math.min(most, Math.max(1, Math.min(W / ((b - a) * this.fit + 1), H / ((d - c) * this.fit + 1)) * 0.72));
    const s = this.fit * this.zoom; this.ox = l + W / 2 - (a + b) / 2 * s - this.fx * this.zoom; this.oy = t + H / 2 - (c + d) / 2 * s - this.fy * this.zoom;
    this.view();
  }
  home() { this.zoom = 1; this.ox = this.oy = 0; this.view(); }
  // Point the camera at a place, showing about r km each way. Slides back to the whole country as r grows.
  look(id, r) {
    const [t, ri, bo, l] = this.pad, W = this.W - l - ri, H = this.H - t - bo, z = Math.min(16, Math.max(1, Math.min(W, H) / 2 / (r / 111.2) / this.fit)), k = Math.min(1, Math.max(0, (z - 1) / 1.6)), m = k * k * (3 - 2 * k);
    const s = this.fit * z, cx = this.X[id] * m + 82.8 * K * (1 - m), cy = this.Y[id] * m - 21.95 * (1 - m);
    this.zoom = z; this.ox = l + W / 2 - cx * s - this.fx * z; this.oy = t + H / 2 - cy * s - this.fy * z; this.view();
  }

  paintBase() {
    const g = this.base.getContext('2d'), w = this.w; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.W, this.H);
    g.beginPath();
    for (const p of w.outline) { p.forEach(([x, y], i) => { const a = x * K * this.s + this.tx, b = -y * this.s + this.ty; i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); }
    g.fillStyle = '#f4f8f4'; g.fill(); g.strokeStyle = '#b9cbc0'; g.lineWidth = 1; g.stroke();
    const z = Math.min(2.6, 0.8 + this.zoom * 0.2);
    for (const [lo, hi, lw, col] of [[0, 60, 0.5, '#a9bdb2'], [60, 200, 0.75, '#8ba396'], [200, 1e9, 1.15, '#6d877a']]) {
      g.beginPath();
      for (let k = 0; k < w.nSec; k++) { const d = w.daily[k]; if (d < lo || d >= hi) continue; g.moveTo(this.px(w.sa[k]), this.py(w.sa[k])); g.lineTo(this.px(w.sb[k]), this.py(w.sb[k])); }
      g.lineWidth = lw * z; g.strokeStyle = col; g.stroke();
    }
    if (this.zoom > 5) { g.fillStyle = '#f4f8f4'; g.strokeStyle = '#4d6659'; g.lineWidth = 1; for (let i = 0; i < w.stations.length; i++) { const x = this.px(i), y = this.py(i); if (x < 0 || y < 0 || x > this.W || y > this.H) continue; g.beginPath(); g.arc(x, y, 2.2, 0, 7); g.fill(); g.stroke(); } }
  }

  // sim: {A, D, roff, base, train, shift, n, done, inf}
  setSim(sim) { this.sim = sim; if (!sim) return; this.cur = new Int32Array(sim.n); this.from = sim.starts; this.last = -1e9; this.hit = new Uint16Array(this.w.nSec); this.restain(); }
  restain() { const g = this.stain.getContext('2d'); g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, this.W, this.H);
    if (!this.hit) return; g.strokeStyle = '#d81f2a'; g.lineCap = 'round'; const all = !!this.reach; g.lineWidth = Math.min(5, 1.8 + this.zoom * 0.3) * (all ? 1.7 : 1);
    for (const [lo, hi, a] of [[1, 2, all ? 0.5 : 0.18], [2, 5, all ? 0.66 : 0.34], [5, 12, all ? 0.8 : 0.52], [12, 1e9, all ? 0.95 : 0.7]]) { g.globalAlpha = a; g.beginPath(); for (let k = 0; k < this.w.nSec; k++) { const h = (this.reach || this.hit)[k]; if (h >= lo && h < hi) { g.moveTo(this.px(this.w.sa[k]), this.py(this.w.sa[k])); g.lineTo(this.px(this.w.sb[k]), this.py(this.w.sb[k])); } } g.stroke(); }
    g.globalAlpha = 1;
  }

  // Move every train to time t and draw. Returns what is going on right now.
  draw(t, { trails = true, stain = true, chain = null, quiet = false, reach = null } = {}) {
    const g = this.c.getContext('2d'), w = this.w, s = this.sim;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.c.width, this.c.height); g.drawImage(this.base, 0, 0);
    const out = { moving: 0, late: 0, late15: 0, lost: 0 };
    if (!s) { this.overlay(g); return out; }
    const rewound = t < this.last; if (rewound) { this.cur.fill(0); this.hit.fill(0); }
    this.last = t; let fresh = false;
    const { A, D, roff, base } = s, lv = this.lv, cur = this.cur;
    const calm = [], hot = [[], [], []], px = this.px.bind(this), py = this.py.bind(this);
    for (let i = 0; i < s.n; i++) {
      const o = roff[i], L = roff[i + 1] - o, b = base[i]; let j = cur[i];
      if (j === 0) { while (j < L - 1 && isNaN(D[o + j])) j++; if (j === L - 1) { continue; } cur[i] = j; }
      if (D[o + j] > t + 30 && A[o + j] !== A[o + j] ) continue;
      while (j < L - 1 && A[o + j + 1] <= t) {
        if (stain && D[o + j] - w.nd[b + j] - s.shift[i] >= lv[0]) { this.hit[w.es[b + j] >> 1]++; fresh = true; }
        j++;
      }
      cur[i] = j;
      const u = w.node[b + j];
      if (j === L - 1) { const l = A[o + j] - w.na[b + j] - s.shift[i]; if (l >= lv[0]) out.lost += l; if (t - A[o + j] > 12) continue; }
      const d = D[o + j]; let x = px(u), y = py(u), late;
      if (d === d && d <= t && j < L - 1) {
        const a = A[o + j + 1]; if (a !== a) continue;
        const v = w.node[b + j + 1], f = Math.min(1, (t - d) / Math.max(0.01, a - d)); x += (px(v) - x) * f; y += (py(v) - y) * f; late = Math.max(d - w.nd[b + j] - s.shift[i], (a - w.na[b + j + 1] - s.shift[i]));
      } else {
        const sd = w.nd[b + j] + s.shift[i]; if (j === 0 && t < sd - 8) continue; if (d !== d && t - sd > 600) continue;
        late = Math.max(j === L - 1 ? A[o + j] - w.na[b + j] - s.shift[i] : 0, j < L - 1 ? t - sd : 0, j ? A[o + j] - w.na[b + j] - s.shift[i] : 0);
      }
      out.moving++;
      if (late < lv[0]) { calm.push(x, y); continue; }
      out.late++; if (late >= 15) out.late15++; if (j < L - 1) out.lost += late;
      const h = late >= lv[2] ? 2 : late >= lv[1] ? 1 : 0; hot[h].push(x, y, i, j);
    }
    if (reach !== this.reach) { this.reach = reach; fresh = true; }
    if (fresh || rewound) this.restain();
    if (stain) g.drawImage(this.stain, 0, 0);
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const z = Math.min(2.4, 0.85 + this.zoom * 0.15) * Math.min(1, Math.max(0.6, this.fit / 21)), r0 = 1.05 * z;
    g.fillStyle = INK; g.globalAlpha = quiet || this.reach ? 0.3 : 0.75; g.beginPath(); for (let q = 0; q < calm.length; q += 2) g.rect(calm[q] - r0, calm[q + 1] - r0, 2 * r0, 2 * r0); g.fill(); g.globalAlpha = 1;
    this.hits = hot;
    for (let h = 0; h < 3; h++) {
      const l = hot[h]; g.strokeStyle = g.fillStyle = RAMP[h];
      if (trails) { g.globalAlpha = 0.55; g.lineWidth = (1.5 + h * 0.5) * z; g.lineCap = 'round'; g.beginPath(); for (let q = 0; q < l.length; q += 4) { const i = l[q + 2]; let j = l[q + 3]; g.moveTo(l[q], l[q + 1]); for (let n = 0; n < 5 && j >= 0; n++, j--) { if (t - (A[roff[i] + j]) > 40) break; g.lineTo(px(w.node[base[i] + j]), py(w.node[base[i] + j])); } } g.stroke(); g.globalAlpha = 1; }
      const r = (2 + h * 0.7) * z; g.beginPath(); for (let q = 0; q < l.length; q += 4) { g.moveTo(l[q] + r, l[q + 1]); g.arc(l[q], l[q + 1], r, 0, 7); } g.fill();
    }
    if (s.inf) {
      g.lineWidth = 1.6;
      for (const i of s.order || []) { const a = t - s.inf.t[i]; if (a < 0) break; if (a > 14) continue; const u = w.node[base[i] + s.inf.node[i]], f = a / 14; g.globalAlpha = 1 - f; g.strokeStyle = RAMP[1]; g.beginPath(); g.arc(this.px(u), this.py(u), 3 + 17 * f, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
    this.overlay(g, chain);
    return out;
  }

  overlay(g, chain) {
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    for (const m of this.marks) {
      if (m.kind === 'fog') { const r = m.km / 111.2 * this.s, x = m.lon * K * this.s + this.tx, y = -m.lat * this.s + this.ty, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(120,140,150,.62)'); q.addColorStop(.75, 'rgba(130,150,158,.42)'); q.addColorStop(1, 'rgba(140,158,165,0)'); g.fillStyle = q; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      if (m.kind === 'heat') { const x = this.px(m.id), y = this.py(m.id); g.fillStyle = `rgba(216,31,42,${m.a})`; g.beginPath(); g.arc(x, y, m.r * Math.sqrt(this.zoom), 0, 7); g.fill(); }
    }
    if (chain) {
      g.lineJoin = 'round';
      for (const [col, lw] of [['#f4f8f4', 8], [INK, 3]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (const p of chain.paths) p.forEach((u, q) => (q ? g.lineTo(this.px(u), this.py(u)) : g.moveTo(this.px(u), this.py(u)))); g.stroke(); }
      chain.stops.forEach((u, q) => { const x = this.px(u), y = this.py(u); g.fillStyle = '#ffc60b'; g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 10, 0, 7); g.fill(); g.stroke(); g.fillStyle = INK; g.font = '700 12px "Anek Latin"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(q + 1, x, y + 1); });
    }
    if (this.labels) {
      g.font = `600 ${this.W < 700 ? 11 : 12.5}px "Anek Latin"`; g.textBaseline = 'middle'; g.lineJoin = 'round';
      const small = this.W < 700 && this.zoom < 1.6, taken = this.marks.filter(m => m.board).map(m => m.id);
      this.big.slice(0, small ? 13 : 99).forEach(i => { if (taken.includes(i)) return; const st = this.w.stations[i], l = SIDE[st.code] === 'l', x = this.px(i), y = this.py(i); g.textAlign = l ? 'right' : 'left'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(244,248,244,.9)'; g.strokeText(st.name, x + (l ? -7 : 7), y); g.fillStyle = INK; g.fillText(st.name, x + (l ? -7 : 7), y); });
    }
    for (const m of this.marks) if (m.board) this.board(g, m);
  }
  // The yellow station board every Indian platform has.
  board(g, m) {
    const s = this.w.stations[m.id], x = this.px(m.id), y = this.py(m.id), hi = m.hindi; g.font = '700 14px "Anek Latin"'; const a = s.name.toUpperCase(), wa = g.measureText(a).width; g.font = '600 13px "Anek Devanagari"'; const wh = hi ? g.measureText(hi).width : 0, W = Math.max(wa, wh) + 22, H = hi ? 40 : 25;
    const below = y - H - 22 < 8, by = below ? y + 16 : y - H - 16, bx = Math.min(this.W - W - 6, Math.max(6, x - W / 2));
    g.strokeStyle = INK; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y); g.lineTo(x, below ? by : by + H); g.stroke();
    g.fillStyle = m.stop ? '#d81f2a' : INK; g.beginPath(); g.arc(x, y, 5.5, 0, 7); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke();
    g.fillStyle = '#ffc60b'; g.fillRect(bx, by, W, H); g.strokeStyle = INK; g.lineWidth = 2; g.strokeRect(bx, by, W, H);
    g.fillStyle = INK; g.textAlign = 'center'; g.textBaseline = 'middle'; if (hi) { g.font = '600 13px "Anek Devanagari"'; g.fillText(hi, bx + W / 2, by + 13); } g.font = '700 14px "Anek Latin"'; g.fillText(a, bx + W / 2, by + (hi ? 29 : 13.5));
  }
  trainAt(x, y, r = 14) { let best = null, bd = r * r; for (const l of this.hits || []) for (let q = 0; q < l.length; q += 4) { const d = (l[q] - x) ** 2 + (l[q + 1] - y) ** 2; if (d < bd) { bd = d; best = l[q + 2]; } } return best; }
  stationAt(x, y) { let best = null, bd = 34 ** 2; this.w.stations.forEach((s, i) => { const d = (this.px(i) - x) ** 2 + (this.py(i) - y) ** 2, busy = this.weight ? this.weight[i] : 1, e = d / (0.25 + busy); if (d < 34 ** 2 && e < bd) { bd = e; best = i; } }); return best; }
}
