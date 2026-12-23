import fs from 'node:fs'; import zlib from 'node:zlib';
import { readPack, unpackTimes } from '../js/pack.js'; import { World } from '../js/engine.js';
export const pack = f => { const b = zlib.gunzipSync(fs.readFileSync(new URL('../data/' + f, import.meta.url))); return readPack(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
export const india = () => new World(unpackTimes(pack('india.bin.gz')));
