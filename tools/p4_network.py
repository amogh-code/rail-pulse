# Stage 4: elementary track network. Consecutive-stop pairs become sections unless a chain of shorter ones covers them.
import pickle, math, heapq, collections, sys
sys.setrecursionlimit(10000)
V,runs=pickle.load(open('work/build/variants.pkl','rb'))
codes,P,S,N,ST,Z,RG=pickle.load(open('work/build/stations.pkl','rb'))
def hav(a,b):
    la1,la2=math.radians(a[1]),math.radians(b[1]);dl=math.radians(b[0]-a[0])
    h=math.sin((la2-la1)/2)**2+math.cos(la1)*math.cos(la2)*math.sin(dl/2)**2
    return 2*6371*math.asin(min(1,math.sqrt(h)))
used=collections.Counter(r[5] for r in runs)
hop=collections.Counter(); hopt={}
key=lambda a,b:(a,b) if a<b else (b,a)
visits=collections.defaultdict(list)   # station -> [(variant, index)]
for v,(tn,st) in V.items():
    for i,(s,a,b) in enumerate(st): visits[s].append((v,i))
    for i in range(len(st)-1):
        a,b=st[i][0],st[i+1][0]
        if a==b or a not in P or b not in P: continue
        k=key(a,b); hop[k]+=used[v]
        if st[i][2] is not None and st[i+1][1] is not None:
            m=max(1,st[i+1][1]-st[i][2]); hopt.setdefault(k,[]).append(m)
hopm={k:sorted(v)[len(v)//2] for k,v in hopt.items()}
E=sorted(((max(0.3,hav(P[a],P[b])),a,b) for a,b in hop))
adj=collections.defaultdict(dict); chain={}
def dij(a,b,L,ban=None):
    dist={a:0};prev={};h=[(0,a)]
    while h:
        d,u=heapq.heappop(h)
        if u==b:
            p=[b]
            while p[-1]!=a: p.append(prev[p[-1]])
            return d,p[::-1]
        if d>dist.get(u,1e9): continue
        for w,l in adj[u].items():
            if ban and key(u,w) in ban: continue
            nd=d+l
            if nd+hav(P[w],P[b])*0.98<=L and nd<dist.get(w,1e9): dist[w]=nd;prev[w]=u;heapq.heappush(h,(nd,w))
    return None
nonel=[]
for d,a,b in E:
    L=d*(1.32 if d>25 else 1.22)+2.0
    r=dij(a,b,L)
    if r: nonel.append((d,a,b))
    else: adj[a][b]=d; adj[b][a]=d
# second look at long leftovers: allow bigger detours when the running time agrees
longs=sorted([(l,a,b) for a in adj for b,l in adj[a].items() if a<b and l>32],reverse=True)
virt=set()
for l,a,b in longs:
    del adj[a][b]; del adj[b][a]
    r=dij(a,b,l*2.0+15)
    t=hopm.get(key(a,b))
    if r and (t is None or r[0]/max(1,t)*60<=135 or hop[key(a,b)]<=8): nonel.append((l,a,b))
    elif l>75 and not r: virt.add(key(a,b)); adj[a][b]=l; adj[b][a]=l
    elif l>75: virt.add(key(a,b))
    else: adj[a][b]=l; adj[b][a]=l
for a,b in virt:
    if b in adj[a]: del adj[a][b]; del adj[b][a]
print('hop pairs',len(E),'elementary',sum(len(x) for x in adj.values())//2,'via chains',len(nonel),'virtual',len(virt),sum(hop[k] for k in virt),'runs')
print('km',round(sum(sum(x.values()) for x in adj.values())/2))
print('virtual',[(k,round(hav(P[k[0]],P[k[1]])),hop[k],hopm.get(k)) for k in virt])
# Route choice for skipped stations: follow the stops that other trains between the same two places make
memo={}
def between(a,b):
    # stations visited between a and b by any train calling at both, weighted by runs
    c=collections.Counter(); 
    va=dict()
    for v,i in visits[a]: va.setdefault(v,i)
    for v,j in visits[b]:
        i=va.get(v)
        if i is None: continue
        lo,hi=(i,j) if i<j else (j,i)
        if hi-lo<2 or hi-lo>60: continue
        for k in range(lo+1,hi): c[V[v][1][k][0]]+=used[v]
    return c
def expand(a,b,depth=0):
    k=(a,b)
    if k in memo: return memo[k]
    if (b,a) in memo: return memo[(b,a)][::-1]
    if b in adj[a]: memo[k]=[a,b]; return memo[k]
    d=max(0.3,hav(P[a],P[b])); best=None
    if depth<40:
        c=between(a,b)
        cand=[(n,x) for x,n in c.items() if x in P and x!=a and x!=b and hav(P[a],P[x])+hav(P[x],P[b])<=d*1.6+6 and hav(P[a],P[x])<d*1.25 and hav(P[x],P[b])<d*1.25]
        if cand:
            m=max(n for n,x in cand)
            # among the popular calling points, take the one nearest the middle
            n,x=max(((n,x) for n,x in cand if n>=0.75*m),key=lambda q:min(hav(P[a],P[q[1]]),hav(P[q[1]],P[b])))
            memo[k]=None
            l=expand(a,x,depth+1); r=expand(x,b,depth+1)
            if l and r: 
                p=l+r[1:]
                # cut loops
                seen={};q=[]
                for s in p:
                    if s in seen: q=q[:seen[s]+1]; seen={y:i for i,y in enumerate(q)}
                    else: seen[s]=len(q); q.append(s)
                best=q
    if not best:
        r=dij(a,b,d*2.0+15); best=r[1] if r else None
    memo[k]=best
    return best
path={}; fail=[]
for d,a,b in sorted(nonel):
    p=expand(a,b)
    if p: path[(a,b)]=p
    else: fail.append((a,b,hop[(a,b)]))
print('no route',len(fail),fail[:20])
def plen(p): return sum(adj[p[i]].get(p[i+1],1e9) for i in range(len(p)-1))
rat=sorted(((plen(p)/max(1,hav(P[a],P[b])),a,b,hop[(a,b)]) for (a,b),p in path.items() if hav(P[a],P[b])>30),reverse=True); print('worst detours',[(round(x[0],2),)+x[1:] for x in rat[:25]])
bad=[x for x in rat if x[0]>1e5]; print('broken',len(bad))
for q in [('CNB','NDLS'),('KOTA','NDLS'),('DDU','PRYJ'),('BPL','KNW'),('DVG','TK'),('RU','SMVB'),('GAYA','DDU'),('MMCT','ST'),('NGP','BPL'),('BZA','MAS')]:
    p=path.get(q) or (path.get((q[1],q[0])) or [])[::-1]; print(q,len(p),round(plen(p)) if p else None,'gc',round(hav(P[q[0]],P[q[1]])),p[:14],'...')
pickle.dump((dict(adj),path,hop,hopm,virt),open('work/build/net.pkl','wb'))
