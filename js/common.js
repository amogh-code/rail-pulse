import { loadPack, unpackTimes } from './pack.js';
import { World } from './engine.js';

const url = p => new URL(p, import.meta.url);
export const world = typeof Worker === 'undefined' ? null : loadPack(url('../data/india.bin.gz')).then(p => new World(unpackTimes(p)));
export const json = p => fetch(url(p)).then(r => r.json());

// Ask the simulation thread for a run. Only the newest answer to each kind of question is used.
const thread = typeof Worker === 'undefined' ? {} : new Worker(url('./worker.js'), { type: 'module' }), waiting = new Map(); let id = 0;
thread.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); data.error ? w.no(new Error(data.error)) : w.yes(data); };
export const ask = m => new Promise((yes, no) => { waiting.set(++id, { yes, no }); thread.postMessage({ ...m, id }); });

// Where each run sits inside the long result arrays.
export function layout(w, runs) {
  const n = runs.length, l = { n, runs, train: new Uint16Array(n), shift: new Float32Array(n), base: new Uint32Array(n), roff: new Uint32Array(n + 1) }; let c = 0;
  runs.forEach(({ t, o }, i) => { l.train[i] = t; l.shift[i] = -1440 * o; l.base[i] = w.noff[t]; l.roff[i] = c; c += w.noff[t + 1] - w.noff[t]; });
  l.roff[n] = c; return l;
}
export const BIN = 5;
// Late trains at every moment, for the strip under a map.
export function curve(w, s, t0, t1, only = null, least = 3) {
  const c = new Float32Array(Math.ceil((t1 - t0) / BIN) + 2);
  for (let i = 0; i < s.n; i++) {
    if (only && isNaN(only[i])) continue;
    const o = s.roff[i], L = s.roff[i + 1] - o, b = s.base[i];
    for (let j = 0; j < L - 1; j++) {
      const a = s.A[o + j + 1], d = s.D[o + j]; if (a !== a || d !== d) continue;
      if (Math.max(d - w.nd[b + j], a - w.na[b + j + 1]) - s.shift[i] < least) continue;
      const from = j && s.A[o + j] === s.A[o + j] ? s.A[o + j] : d, x = Math.max(0, Math.round((from - t0) / BIN)), y = Math.min(c.length - 1, Math.round((a - t0) / BIN)); if (y > x) { c[x]++; c[y]--; }
    }
  }
  for (let q = 1; q < c.length; q++) c[q] += c[q - 1];
  return c;
}
export const RAD = Math.PI / 180;
export const km = (a, b) => 12742 * Math.asin(Math.sqrt(Math.sin((a.lat - b.lat) * RAD / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin((a.lon - b.lon) * RAD / 2) ** 2));
export const calm = typeof matchMedia === 'undefined' ? { matches: false } : matchMedia('(prefers-reduced-motion: reduce)');
export const $ = id => document.getElementById(id);
export const PLAY = '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z"/></svg>', PAUSE = '<svg viewBox="0 0 24 24"><path d="M7 4h4v16H7zM14 4h4v16h-4z"/></svg>';

// The strip of time: hours along the bottom, late trains as red ink, a handle to pull.
export class Strip {
  constructor(canvas, t0, t1, onMove) {
    Object.assign(this, { c: canvas, t0, t1, lines: [], marks: [] });
    const at = e => { const r = canvas.getBoundingClientRect(); onMove(Math.min(t1, Math.max(t0, t0 + (e.clientX - r.left - 8) / (r.width - 16) * (t1 - t0)))); };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); this.held = true; at(e); });
    canvas.addEventListener('pointermove', e => { if (this.held) at(e); });
    for (const x of ['pointerup', 'pointercancel']) canvas.addEventListener(x, () => { this.held = false; });
    canvas.addEventListener('keydown', e => { const d = { ArrowRight: 10, ArrowLeft: -10, PageUp: 60, PageDown: -60 }[e.key]; if (d) { e.preventDefault(); onMove(Math.min(t1, Math.max(t0, this.t + d))); } });
  }
  draw(t, label) {
    this.t = t; const c = this.c, d = Math.min(2, devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight; if (!W) return;
    if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); }
    const g = c.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const x = v => 8 + (v - this.t0) / (this.t1 - this.t0) * (W - 16), y0 = H - 19, top = 4;
    const most = Math.max(20, ...this.lines.map(l => l.c.reduce((a, b) => Math.max(a, b), 0)));
    for (const m of this.marks) { g.fillStyle = '#ffc60b'; g.fillRect(x(m.from), y0 - 3, Math.max(3, x(m.to) - x(m.from)), 9); }
    for (const l of this.lines) {
      const y = v => y0 - v / most * (y0 - top); g.beginPath(); g.moveTo(8, y0);
      l.c.forEach((v, q) => g.lineTo(x(Math.min(this.t1, this.t0 + q * BIN)), y(v))); g.lineTo(W - 8, y0);
      if (l.fill) { g.globalAlpha = 0.28; g.fillStyle = l.fill; g.fill(); g.save(); g.beginPath(); g.rect(0, 0, x(t), H); g.clip(); g.globalAlpha = 1; g.beginPath(); g.moveTo(8, y0); l.c.forEach((v, q) => g.lineTo(x(Math.min(this.t1, this.t0 + q * BIN)), y(v))); g.lineTo(W - 8, y0); g.fill(); g.restore(); g.globalAlpha = 1; }
      else { g.strokeStyle = l.line; g.lineWidth = 2; g.stroke(); }
    }
    g.fillStyle = '#12211c'; g.fillRect(8, y0, W - 16, 2); g.font = '600 13px "Anek Latin"'; g.textBaseline = 'top'; g.textAlign = 'center';
    const step = W < 330 ? 720 : W < 620 ? 360 : 180; for (let h = Math.ceil(this.t0 / step) * step; h <= this.t1; h += step) { const q = x(h); g.fillRect(q - 0.75, y0, 1.5, 6); if (Math.abs(q - x(t)) > 34 && q > 18 && q < W - 18) g.fillText(`${String(h / 60 % 24).padStart(2, '0')}:00`, q, y0 + 7); }
    const q = x(t), bx = Math.min(W - 27, Math.max(27, q)); g.fillRect(q - 1.5, 0, 3, y0 + 3); g.fillRect(bx - 26, y0 + 2, 52, 17); g.fillStyle = '#fff'; g.font = '700 13.5px "Anek Latin"'; g.fillText(label, bx, y0 + 5);
    c.setAttribute('aria-valuetext', label); c.setAttribute('aria-valuenow', Math.round((t - this.t0) / (this.t1 - this.t0) * 100));
  }
}
