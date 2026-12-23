# Stage 6: settle single/double and headway for every section, borrowing strength from neighbours where data is thin.
import pickle, numpy as np, collections, math
adj,path,hop,hopm,virt=pickle.load(open('work/build/net.pkl','rb'))
R=pickle.load(open('work/build/sections.pkl','rb'))
V,runs=pickle.load(open('work/build/variants.pkl','rb'))
key=lambda a,b:(a,b) if a<b else (b,a)
und=[(a,b) for a in adj for b in adj[a] if a<b]
def ev(a,b):
    r=[R.get(f'{a}|{b}'),R.get(f'{b}|{a}')]
    return sum(x['same'] for x in r if x)/2,sum(x['cross'] for x in r if x)/2
LS,LD=0.12,1.0
E={}; L={}
for k in und:
    s,c=ev(*k); E[k]=(s,c); L[k]=0.0 if c<=0 else s*math.log(LD/LS)-(LD-LS)*c
used=collections.Counter(r[5] for r in runs); days=len(set(r[1] for r in runs))
sec=collections.Counter()
def route(a,b):
    if b in adj.get(a,{}): return [a,b]
    p=path.get((a,b))
    if p: return p
    p=path.get((b,a)); return p[::-1] if p else None
for v,(tn,st) in V.items():
    w=used[v]/days
    for i in range(len(st)-1):
        a,b=st[i][0],st[i+1][0]
        p=route(a,b) if a!=b else None
        if p:
            for x,y in zip(p,p[1:]): sec[key(x,y)]+=w
prior={k:(-1.2 if sec[k]<10 else -0.8 if sec[k]<22 else 0.0 if sec[k]<45 else 0.8 if sec[k]<70 else 2.5) for k in und}
clip=lambda x:max(-6,min(6,x))
B={k:clip(L[k])+prior[k] for k in und}
nb={}
for a,b in und:
    n=[]
    for x,y in ((a,b),(b,a)):
        o=[z for z in adj[y] if z!=x]
        n+=[(key(y,z),1.0/len(o)) for z in o]
    nb[(a,b)]=n
cur=dict(B)
for it in range(60):
    cur={k:0.5*cur[k]+0.5*(B[k]+3.0*(sum(w*math.tanh(cur[q]/2) for q,w in nb[k])/2 if nb[k] else 0)) for k in und}
dbl={k:cur[k]>0 for k in und}
km=lambda k:adj[k[0]][k[1]]
tot=sum(map(km,und)); dk=sum(km(k) for k in und if dbl[k]); strong=[k for k in und if abs(L[k])>4]
print('sections',len(und),'strong',len(strong),'double km',round(dk),'of',round(tot),round(dk/tot,3),'agree',np.mean([(L[k]>0)==dbl[k] for k in strong]))
def corridor(l):
    out=[]
    for a,b in zip(l,l[1:]):
        p=route(a,b)
        if not p: out.append(f'{a}-{b}?'); continue
        q=[key(x,y) for x,y in zip(p,p[1:])]; out.append(f"{a}-{b}:{sum(km(k) for k in q if dbl[k])/sum(map(km,q)):.2f}")
    return out
for name,l in {'Delhi-Howrah':['NDLS','CNB','PRYJ','DDU','GAYA','DHN','ASN','HWH'],'Delhi-Mumbai':['NDLS','MTJ','KOTA','RTM','BRC','ST','BVI'],'Konkan':['PNVL','CHI','RN','MAO','KAWR','MAJN'],'Jaisalmer':['JU','JSM'],'GrandTrunk':['AGC','GWL','VGLJ','BPL','NGP','BPQ','BZA','MAS'],'Howrah-Chennai':['HWH','KGP','BBS','VSKP','BZA'],'Kerala':['SRR','ERS','KTYM','TVC'],'Assam':['NJP','GHY','LMG','DBRG'],'MumbaiPune':['CSMT','PUNE','SUR','WADI','GTL','RU'],'Jammu':['JUC','PTKC','JAT'],'Rameswaram':['MDU','RMM'],'Gorakhpur':['LKO','GD','GKP','CPR']}.items(): print(name,corridor(l)) if name in ("Konkan","Assam","Kerala","GrandTrunk") else None
# headway exclusion by run time
rows=[(dbl[k],R[f'{a}|{b}']) for k in und for a,b in (k,k[::-1]) if f'{a}|{b}' in R]
for d in (False,True):
    for lo,hi in ((1,4),(4,6),(6,8),(8,10),(10,13),(13,18),(18,30)):
        q=[r for x,r in rows if x==d and lo<=r['run']<hi]
        s=np.sum([r['gd']+r['ga'] for r in q],0); c=np.sum([r['gdc']+r['gac'] for r in q],0); g=s/np.maximum(c,1)
        print('double' if d else 'single',lo,hi,len(q),'excl',round(np.clip(1-g[:21],0,1).sum(),1),'half',int(np.argmax(g>=.5)),np.round(g[:21:2],2))
pickle.dump((dbl,L,dict(sec),E,cur),open('work/build/track.pkl','wb'))
