import {world} from './clean.mjs';import {Sim} from '../site/js/engine.js';
const w=world(),s=new Sim(w,w.day(2,360,2880)),id=c=>w.stations.find(x=>x.code===c).id;
const show=(n,ev)=>{s.run(ev,null,4000);let h=0,l=0,m=0,g=0;const y={};for(let i=0;i<s.n;i++){if(!isNaN(s.inf.t[i])){h++;g=Math.max(g,s.inf.gen[i]);y[s.inf.why[i]]=(y[s.inf.why[i]]||0)+1}const f=s.finalLate(i);if(f>15)l++;m+=Math.max(0,f)}console.log(n,'hit',h,'late15',l,'min',Math.round(m),'depth',g,JSON.stringify(y))};
for(const c of ['CNB','PRYJ','DDU','NDLS','ET','BPL','KYN','HWH','MAS'])for(const h of [2,4])show(c+' '+h+'h',[{kind:'station',id:id(c),from:420,to:420+60*h}]);
show('fog',[{kind:'fog',lon:80,lat:27.2,km:420,from:300,to:660,slow:.8}]);
