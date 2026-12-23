# Stage 3: trustworthy station positions. Repairs wrong or missing ones from the neighbours in the timetable.
import pickle, math, csv, json, collections
import numpy as np
V,runs=pickle.load(open('work/build/variants.pkl','rb'))
codes,P0,src,N,_=pickle.load(open('work/st1.pkl','rb')) if False else (None,)*5
dm=json.load(open('work/raw/datameet/stations.json'))
D={};N={};ST={};Z={}
for f in dm['features']:
    p=f['properties'];g=f['geometry'];N[p['code']]=p['name'];ST[p['code']]=p.get('state');Z[p['code']]=p.get('zone')
    if g and g['coordinates'] and g['coordinates'][0]: D[p['code']]=tuple(g['coordinates'][:2])
RG={r['station_code']:r for r in csv.DictReader(open('work/raw/railgrid/datasets/stations/stations.csv'))}
def hav(a,b):
    la1,la2=math.radians(a[1]),math.radians(b[1]);dl=math.radians(b[0]-a[0])
    h=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin(dl/2)**2
    return 2*6371*math.asin(min(1,math.sqrt(h)))
used=collections.Counter()
for r in runs: used[r[5]]+=1
trip=collections.defaultdict(collections.Counter); pair=collections.defaultdict(dict)
codes=collections.Counter()
for v,(tn,st) in V.items():
    w=used[v]
    for i,(s,a,b) in enumerate(st):
        codes[s]+=w
        if i+1<len(st) and b is not None and st[i+1][1] is not None:
            o=st[i+1][0]; m=max(1,st[i+1][1]-b)
            for x,y in ((s,o),(o,s)):
                q=pair[x].get(y); pair[x][y]=(min(m,q[0]) if q else m,(q[1] if q else 0)+w)
        if 0<i<len(st)-1 and a is not None and b is not None and st[i-1][2] is not None and st[i+1][1] is not None:
            t1=max(1,a-st[i-1][2]);t2=max(1,st[i+1][1]-b)
            trip[s][(st[i-1][0],st[i+1][0],round(t1/(t1+t2),2))]+=w
P={};src={}
for k in codes:
    if k in D: P[k]=D[k];src[k]='datameet'
    elif k in RG and RG[k]['latitude']: P[k]=(float(RG[k]['longitude']),float(RG[k]['latitude']));src[k]='wikidata'
def wmed(v,w):
    o=np.argsort(v);v=np.array(v)[o];w=np.array(w,float)[o];c=np.cumsum(w);return v[np.searchsorted(c,c[-1]/2)]
def badness(s,pos,skip):
    v=[];w=[]
    for (a,b,f),n in trip[s].items():
        if a in P and b in P and a not in skip and b not in skip and a!=b:
            ab=hav(P[a],P[b]); det=hav(P[a],pos)+hav(pos,P[b])-ab
            v.append(det/ max(12,ab)); w.append(n)
    if v: return wmed(v,w),len(v)
    v=[];w=[]
    for o,(m,n) in pair[s].items():
        if o in P and o not in skip:
            d=hav(P[o],pos); v.append(max(0,(d-8)/m*60/130-1)); w.append(n)
    return (wmed(v,w),len(v)) if v else (0,0)
flag={}
for it in range(8):
    sc=[(badness(s,P[s],flag),s) for s in P if s not in flag]
    worst=[(b[0],s) for b,s in sc if b[0]>1.0]
    if not worst: break
    worst.sort(reverse=True)
    cut=max(1.0,worst[0][0]*0.45)
    new=[s for b,s in worst if b>=cut]
    for s in new: flag[s]=1
    print('pass',it,'flagged',len(new),'worst',worst[:5])
print('flagged total',len(flag))
fixed={}
for s in list(flag):
    alt=None
    if s in RG and RG[s]['latitude']:
        q=(float(RG[s]['longitude']),float(RG[s]['latitude']))
        if hav(q,P[s])>5 and badness(s,q,flag)[0]<0.5: alt=q
    if alt: fixed[s]=(alt,'wikidata')
missing=[s for s in codes if s not in P]
Q={k:v for k,v in P.items() if k not in flag}; S=dict((k,src[k]) for k in Q)
for s,(q,why) in fixed.items(): Q[s]=q;S[s]=why
todo=[s for s in codes if s not in Q]
print('to infer',len(todo))
for it in range(12):
    done=[]
    for s in todo:
        X=[];Y=[];W=[]
        for (a,b,f),n in trip[s].items():
            if a in Q and b in Q:
                X.append(Q[a][0]+(Q[b][0]-Q[a][0])*f);Y.append(Q[a][1]+(Q[b][1]-Q[a][1])*f);W.append(n)
        if X: done.append((s,(wmed(X,W),wmed(Y,W))))
    if not done:
        # line of unknown stations: use the nearest known neighbour on one side, nudged
        for s in todo:
            k=[(m,o) for o,(m,n) in pair[s].items() if o in Q]
            if k: m,o=min(k); done.append((s,(Q[o][0]+0.03,Q[o][1]+0.02))); 
    for s,p in done: Q[s]=(float(p[0]),float(p[1]));S[s]='inferred'
    todo=[s for s in todo if s not in Q]
    if not todo: break
print('left',todo[:10],len(todo)); print(collections.Counter(S.values()))
# final check
bad=[(round(badness(s,Q[s],{})[0],2),s,S[s]) for s in Q]; 
P=Q; bad=sorted([(round(badness(s,Q[s],{})[0],2),s,S[s],codes[s]) for s in Q],reverse=True); print(bad[:25]); print('over 1:',sum(b[0]>1 for b in bad))
out=[b for b in Q if not(68<Q[b][0]<97.6 and 6.5<Q[b][1]<37.2)]; print('outside',out[:20])
pickle.dump((dict(codes),Q,S,N,ST,Z,RG),open('work/build/stations.pkl','wb'))
