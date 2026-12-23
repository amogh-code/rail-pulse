// Held-out check: every parameter was learned from runs up to 30 November 2026; these are December days.
import fs from 'fs';import zlib from 'zlib';import {readPack} from '../site/js/pack.js';import {world} from './clean.mjs';import {realRuns,forecast,score} from '../site/js/real.js';
const ab=f=>{const b=zlib.gunzipSync(fs.readFileSync(f));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const w=world(),out=[];const off={following:false,crossing:false,giveWay:false,platforms:false,trainsets:false};
for(const d of process.argv[3].split(',')){const day=readPack(ab(`work/days/2026-12-${d}.bin.gz`)),R=realRuns(w,day);for(const T of [360,600,840]){for(const [nm,op] of [['full',{}],['alone',off]]){const {snap,sim}=forecast(w,day,R,T,{friction:true,...op},T+640);const r=score(w,day,R,snap,sim);out.push({d,T,nm,n:[...r.n],sim:[...r.sim],same:[...r.same],zero:[...r.zero]})}}}
fs.writeFileSync(process.argv[2],JSON.stringify(out));
