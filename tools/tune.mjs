import fs from 'fs';import zlib from 'zlib';import {readPack} from '../site/js/pack.js';import {world} from './clean.mjs';import {realRuns,forecast,score} from '../site/js/real.js';
const ab=f=>{const b=zlib.gunzipSync(fs.readFileSync(f));return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)};
const [q,days,...o]=process.argv.slice(2);const w=world(+q);const opts=o.map(x=>[x,JSON.parse(x)]);
for(const [nm,op] of opts){const S={n:0,sim:0,same:0,zero:0};const B=[0,1,2,3,4].map(()=>[0,0,0]);
for(const d of days.split(',')){const day=readPack(ab(`work/days/${d}.bin.gz`)),R=realRuns(w,day);for(const T of [360,600,840]){const {snap,sim}=forecast(w,day,R,T,op);const r=score(w,day,R,snap,sim);r.n.forEach((n,h)=>{S.n+=n;S.sim+=r.sim[h];S.same+=r.same[h];S.zero+=r.zero[h];B[h][0]+=n;B[h][1]+=r.sim[h];B[h][2]+=r.same[h]})}}
console.log('q',q,nm,'n',S.n,'model',(S.sim/S.n).toFixed(2),'same',(S.same/S.n).toFixed(2),'timetable',(S.zero/S.n).toFixed(2),'by 2h',B.map(b=>(b[1]/b[0]).toFixed(1)+'/'+(b[2]/b[0]).toFixed(1)).join(' '))}
