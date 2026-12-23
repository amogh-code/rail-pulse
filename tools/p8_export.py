# Stage 8: pack stations, sections, timetable and real days into small binary files.
import pickle, numpy as np, collections, datetime, json, gzip, math, duckdb, re, sys
from shapely.geometry import shape
adj,path,hop,hopm,virt=pickle.load(open('build/net.pkl','rb')); dbl,L,sec,E,cur=pickle.load(open('build/track.pkl','rb'))
V,runs=pickle.load(open('build/variants.pkl','rb')); codes,P,S,N,ST,Z,RG=pickle.load(open('build/stations.pkl','rb'))
RUN,POOL,DW,LINKS,Q=pickle.load(open('build/params.pkl','rb'))
c=duckdb.connect('build/base.duckdb',read_only=True); c.execute('set threads=4')
NAME=dict((a,(b,x)) for a,b,x in c.execute('select tn,name,cat from names').fetchall())
CATS=['RAJ','SHT','VNDB','DRNT','TEJ','GBR','JSH','SUF','MEX','AMTB','TOD','PAS','MEMU','DMU','EMU','SUB']
fixc={'VNDS':'VNDB','VNDM':'VNDB','TRST':'TOD','PEXP':'TOD','INGL':'TOD'}
cl=lambda x:0 if x in CATS[:7] else 1 if x in CATS[7:11] else 2
W0,W1=datetime.date(2026,11,23),datetime.date(2026,12,20)
cnt=collections.defaultdict(collections.Counter); wk=collections.defaultdict(collections.Counter)
for tn,d,st,cat,n,v in runs:
    if W0<=d<=W1 and st!='not_started': cnt[tn][v]+=1; wk[tn][d.weekday()]+=1
main={}; mask={}
def ok(v):
    st=V[v][1]
    if len(st)<2: return False
    t=-1
    for i,(s,a,b) in enumerate(st):
        if s not in P: return False
        if i and (a is None or a<t): return False
        if i: t=a
        if i<len(st)-1:
            if b is None or b<t: return False
            t=b
            if st[i+1][0]==s: return False
    return t>0 or True
key=lambda a,b:(a,b) if a<b else (b,a)
def hasroute(a,b): return b in adj.get(a,{}) or (a,b) in path or (b,a) in path
drop=0
for tn,x in cnt.items():
    v,_=x.most_common(1)[0]
    m=sum(1<<w for w in range(7) if wk[tn][w]>=2)
    if not ok(v) or not all(hasroute(V[v][1][i][0],V[v][1][i+1][0]) for i in range(len(V[v][1])-1)): drop+=1; continue
    main[tn]=v; mask[tn]=m
tns=sorted(main); ti={t:i for i,t in enumerate(tns)}
print('trains',len(tns),'dropped',drop,'per weekday',[sum(mask[t]>>w&1 for t in tns) for w in range(7)])
# stations actually needed
use=set()
hops={}
def route(a,b):
    if b in adj.get(a,{}): return [a,b]
    p=path.get((a,b)); return p if p else path[(b,a)][::-1]
for t in tns:
    st=V[main[t]][1]
    for i in range(len(st)-1):
        r=route(st[i][0],st[i+1][0]); use.update(r)
        if len(r)>2: hops[(st[i][0],st[i+1][0])]=r[1:-1]
for a,b in dbl: use.add(a);use.add(b)
stn=sorted(use,key=lambda s:-codes.get(s,0)); si={s:i for i,s in enumerate(stn)}
MOD={'DDU':'Pt Deen Dayal Upadhyaya','PRYJ':'Prayagraj','VGLJ':'Jhansi','CSMT':'Mumbai CSMT','MMCT':'Mumbai Central','SBC':'Bengaluru City','BNC':'Bengaluru Cantt','YPR':'Yesvantpur','SMVB':'Bengaluru SMVT','MAS':'Chennai Central','MS':'Chennai Egmore','TVC':'Thiruvananthapuram','RKMP':'Rani Kamlapati','BNRS':'Banaras','BSB':'Varanasi','KLBG':'Kalaburagi','NDLS':'New Delhi','DLI':'Old Delhi','NZM':'Hazrat Nizamuddin','ANVT':'Anand Vihar','CNB':'Kanpur Central','HWH':'Howrah','AYC':'Ayodhya Cantt','AY':'Ayodhya Dham','MYS':'Mysuru','UBL':'Hubballi','BGM':'Belagavi','MAQ':'Mangaluru Central','MAJN':'Mangaluru','BDTS':'Bandra Terminus','LTT':'Mumbai LTT','PNBE':'Patna','PPTA':'Patliputra','LKO':'Lucknow','LJN':'Lucknow NE','SDAH':'Sealdah','NGP':'Nagpur','BZA':'Vijayawada','VSKP':'Visakhapatnam','GHY':'Guwahati','JP':'Jaipur','ADI':'Ahmedabad','ST':'Surat','BRC':'Vadodara','PUNE':'Pune','ERS':'Ernakulam','ERN':'Ernakulam Town','CAPE':'Kanniyakumari','SVDK':'Katra','JAT':'Jammu Tawi','ET':'Itarsi','BPL':'Bhopal','INDB':'Indore','R':'Raipur','BSP':'Bilaspur','TATA':'Tatanagar','RNC':'Ranchi','BBS':'Bhubaneswar','PURI':'Puri','SC':'Secunderabad','HYB':'Hyderabad','KCG':'Kacheguda','TPTY':'Tirupati','CBE':'Coimbatore','MDU':'Madurai','AGC':'Agra Cantt','GWL':'Gwalior','KOTA':'Kota','UMB':'Ambala Cantt','ASR':'Amritsar','CDG':'Chandigarh','GKP':'Gorakhpur','MFP':'Muzaffarpur','KGP':'Kharagpur','ASN':'Asansol','GAYA':'Gaya','DHN':'Dhanbad','NJP':'New Jalpaiguri','KIR':'Katihar','BVI':'Borivali','KYN':'Kalyan','RU':'Renigunta','SA':'Salem','ED':'Erode','TPJ':'Tiruchirappalli','VSG':'Vasco da Gama','MAO':'Madgaon','ALJN':'Aligarh','TDL':'Tundla','SPJ':'Samastipur','DBG':'Darbhanga','SVPM':'Porbandar','SPN':'Shahjahanpur','PNVL':'Panvel','LDH':'Ludhiana','MTJ':'Mathura','BPQ':'Balharshah','JBP':'Jabalpur','STA':'Satna','MMR':'Manmad','BSL':'Bhusaval','AGTL':'Agartala','DBRG':'Dibrugarh','SCL':'Silchar','LMG':'Lumding','MLDT':'Malda Town','RMM':'Rameswaram','CLT':'Kozhikode','QLN':'Kollam','PGT':'Palakkad','WADI':'Wadi','GTL':'Guntakal','SUR':'Solapur','WL':'Warangal','BE':'Bareilly','MB':'Moradabad','SRE':'Saharanpur','HW':'Haridwar','DDN':'Dehradun','JU':'Jodhpur','BKN':'Bikaner','AII':'Ajmer','UDZ':'Udaipur','JSM':'Jaisalmer','RJT':'Rajkot','OKHA':'Okha','VRL':'Veraval','BVC':'Bhavnagar','BHUJ':'Bhuj'}
def nice(s):
    if s in MOD: return MOD[s]
    n=N.get(s) or (RG[s]['station_name'] if s in RG else s)
    n=re.sub(r'\s+',' ',n.strip()); n=re.sub(r'\b(JN|JN\.|JUNCTION|Jn|Junction)\b\.?','',n).strip()
    return ' '.join(w.capitalize() if len(w)>1 else w.upper() for w in n.split()) or s
names=[nice(s) for s in stn]
secs=[(a,b) for a,b in dbl]; 
# platforms: most trains ever standing together (kept to runs before December)
q="select s,date_diff('day',DATE '2026-10-01',d)*1440+aa a,date_diff('day',DATE '2026-10-01',d)*1440+ad b from stops where ar and dr and ad>=aa and ad-aa<180 and d<='2026-11-30'"
r=c.sql(q).fetchnumpy(); o=np.argsort(r['s'],kind='stable'); s_=np.asarray(r['s'])[o].astype(str);a_=np.asarray(r['a'])[o];b_=np.asarray(r['b'])[o]
plat=np.zeros(len(stn),np.uint8); b0=np.flatnonzero(np.r_[True,s_[1:]!=s_[:-1]]); b1=np.r_[b0[1:],len(s_)]
for x,y in zip(b0,b1):
    if s_[x] not in si: continue
    A_=np.sort(a_[x:y]);B_=np.sort(b_[x:y]); k=np.arange(1,len(A_)+1)-np.searchsorted(B_,A_,'left'); plat[si[s_[x]]]=min(255,int(np.percentile(k,99.95)))
print('platforms',{k:int(plat[si[k]]) for k in ('NDLS','CNB','HWH','BZA','NGP','MAS','PRYJ','ET')})
# timetable arrays
off=[0];SS=[];AR=[];DE=[];RQ=[];DQ=[]
pool2={}
for t in tns:
    st=V[main[t]][1]; k=cl(fixc.get(NAME[t][1],NAME[t][1])); 
    for i,(s,a,b) in enumerate(st):
        SS.append(si[s]);AR.append(b if i==0 else a);DE.append(a if i==len(st)-1 else b)
        if i<len(st)-1:
            sr=max(1,st[i+1][1]-b); last=i==len(st)-2
            x=RUN.get((t,s,st[i+1][0])); y=POOL.get((k,s,st[i+1][0]))
            base=np.array([.86,.92,.96,1.0])*sr*(0.95 if last else 1)
            n=0;v=base
            if y and y[0]>=5: yy=np.minimum(np.array(y[1]),sr*1.6+3); w=y[0]/(y[0]+8); v=w*yy+(1-w)*base
            if x: xx=np.minimum(np.array(x[1]),sr*1.6+3); w=x[0]/(x[0]+8); v=w*xx+(1-w)*v
            RQ.append(np.clip(v,0.4*sr,1.6*sr+3))
        else: RQ.append(np.zeros(4))
        if 0<i<len(st)-1:
            sd=b-a; x=DW.get((t,s)); base=np.array([.5,.65,.8,.95])*min(sd,12)
            v=base
            if x: w=x[0]/(x[0]+5); v=w*np.minimum(np.array(x[1]),max(sd,1)*1.5+2)+(1-w)*base
            DQ.append(np.clip(v,0,max(sd,1)*1.5+2))
        else: DQ.append(np.zeros(4))
    off.append(len(SS))
RQ=np.array(RQ,np.float32);DQ=np.array(DQ,np.float32)
# shared trainsets
lk=[]
for sc,a,b,o,g,tests,hit,viol,pair in LINKS:
    if a in ti and b in ti and V[main[a]][1][-1][0]==o and V[main[b]][1][0][0]==o: lk.append((ti[a],ti[b],round(g),min(hit,60000)))
print('links',len(lk),'stops',len(SS),'stations',len(stn),'hops',len(hops))
g=shape(json.load(open('raw/maps/india-composite.geojson'))['features'][0]['geometry']); polys=[p.simplify(0.03) for p in g.geoms if p.area>0.02 or p.bounds[0]>92]
out=[[[round(x,3),round(y,3)] for x,y in p.exterior.coords] for p in polys if len(p.exterior.coords)>4]
def tname(t):
    st=V[main[t]][1]; return NAME[t][0]
head=dict(stations=[[s,n,round(P[s][0],4),round(P[s][1],4),int(p)] for s,n,p in zip(stn,names,plat)],
 sections=[[si[a],si[b],round(adj[a][b],1),int(dbl[(a,b)])] for a,b in secs],
 cats=CATS,trains=[[t,NAME[t][0],CATS.index(fixc.get(NAME[t][1],NAME[t][1])),mask[t]] for t in tns],
 hops=[[si[a],si[b]]+[si[x] for x in p] for (a,b),p in hops.items()],links=lk,outline=out,window=['2026-11-23','2026-12-20'])
def pack(fn,meta,arrs):
    b=b'';toc=[]
    for n,a in arrs:
        while len(b)%4: b+=b'\0'
        toc.append([n,a.dtype.str,len(b),int(a.size)]); b+=a.tobytes()
    meta['arrays']=toc; h=json.dumps(meta,separators=(',',':'),ensure_ascii=False).encode()
    h+=b' '*((-len(h)-4)%4); raw=len(h).to_bytes(4,'little')+h+b
    open(fn,'wb').write(gzip.compress(raw,9,mtime=0)); print(fn,len(raw),'->',round(len(gzip.compress(raw,9))/1e6,2),'MB')
d8=lambda x:np.asarray(x)
rel=[('off',np.array(off,np.uint32)),('stop',np.array(SS,np.uint16)),('arr',np.array(AR,np.uint16)),('dep',np.array(DE,np.uint16))]
pack('days/tune.bin.gz',dict(head),rel+[('rq',RQ.reshape(-1)),('dq',DQ.reshape(-1))])
json.dump(head['trains'][:0],open('/tmp/x','w'))
pickle.dump((head,rel,RQ,DQ),open('build/export.pkl','wb'))
# real days
def days(lo,hi):
    byd=collections.defaultdict(list)
    for r in c.execute(f"select tn,d,any_value(st),list(aa order by seq),list(ad order by seq),count(*) from stops where d>='{lo-datetime.timedelta(days=3)}' and d<='{hi}' and st not in ('cancelled','not_started') group by 1,2").fetchall(): byd[r[1]].append(r)
    rv={(r[0],r[1]):r[5] for r in runs}
    d=lo
    while d<=hi:
        T=[];D=[];X=[];Y=[];tot=0
        for o in range(4):
            dd=d-datetime.timedelta(days=o)
            for tn,_,st,aa,ad,n in byd.get(dd,[]):
                if tn not in ti: continue
                v=rv[(tn,dd)]; sc=V[main[tn]][1]
                if v!=main[tn]: 
                    if [q[0] for q in V[v][1]]!=[q[0] for q in sc]: continue
                last=sc[-1][1]
                if last<o*1440-600 or (o and last<o*1440 and not any(x and x>o*1440 for x in aa)): continue
                T.append(ti[tn]);D.append(o)
                i0=off[ti[tn]]
                X+=[32767 if x is None else max(-600,min(6000,x-AR[i0+i])) for i,x in enumerate(aa)]
                Y+=[32767 if x is None else max(-600,min(6000,x-DE[i0+i])) for i,x in enumerate(ad)]
        yield d,T,D,np.array(X,np.int16),np.array(Y,np.int16)
        d+=datetime.timedelta(days=1)
if "days" in sys.argv:
  for lo,hi in ((datetime.date(2026,11,24),datetime.date(2026,11,30)),(datetime.date(2026,12,1),datetime.date(2026,12,21))):
      for d,T,D,X,Y in days(lo,hi):
          pack(f'days/{d}.bin.gz',dict(date=str(d),runs=len(T)),[('train',np.array(T,np.uint16)),('day',np.array(D,np.uint8)),('ad',X),('dd',Y)])
