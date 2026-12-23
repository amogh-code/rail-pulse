// Reads the small binary files in /data: a JSON header followed by typed arrays, gzipped.
const TYPES = { '<u2': Uint16Array, '<i2': Int16Array, '<u4': Uint32Array, '<f4': Float32Array, '|u1': Uint8Array, '|i1': Int8Array };

export async function gunzip(buf) {
  const s = new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')));
  return s.arrayBuffer();
}

export function readPack(raw) {
  const n = new DataView(raw).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n)));
  for (const [name, type, at, size] of head.arrays) head[name] = new TYPES[type](raw, 4 + n + at, size);
  return head;
}

export async function loadPack(url) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  const buf = await r.arrayBuffer();
  const b = new Uint8Array(buf, 0, 2);
  return readPack(b[0] === 0x1f && b[1] === 0x8b ? await gunzip(buf) : buf);
}

// Running times are stored in twentieths of a minute and stops in quarters, to keep the file small.
export function unpackTimes(p) {
  if (p.run20) { p.run = Float32Array.from(p.run20, x => x / 20); p.dwell = Float32Array.from(p.dwell4, x => x / 4); }
  return p;
}
