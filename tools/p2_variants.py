# Stage 2: schedule variants per train, and which weekdays each train runs.
import duckdb, polars as pl, numpy as np, pickle, collections
c=duckdb.connect('work/build/base.duckdb',read_only=True)
print(c.execute("select ar, dr, count(*) n, count(aa), count(ad) from stops group by 1,2").fetchall())
df=c.execute("select tn, cat, d, st, seq, s, sa, sd from stops order by tn,d,seq").to_arrow_table()
df=pl.from_arrow(df)
print(df.shape)
# signature
g=df.group_by(['tn','d'],maintain_order=True).agg(pl.col('st').first(),pl.col('cat').first(),pl.len().alias('n'),
   pl.concat_str([pl.col('s'),pl.col('sa').cast(pl.String).fill_null('-'),pl.col('sd').cast(pl.String).fill_null('-')],separator='|').str.join(';').alias('sig'))
print(g.shape)
var={}   # (tn,sig)->variant id
runs=[]
for tn,d,st,cat,n,sig in g.iter_rows():
    k=(tn,sig)
    v=var.setdefault(k,len(var))
    runs.append((tn,d,st,cat,n,v))
print('variants',len(var),'trains',len(set(k[0] for k in var)))
V={}
for (tn,sig),v in var.items():
    st=[]
    for p in sig.split(';'):
        s,a,b=p.split('|'); st.append((s,None if a=='-' else int(a),None if b=='-' else int(b)))
    V[v]=(tn,st)
pickle.dump((V,runs),open('work/build/variants.pkl','wb'))
# how different are variants of the same train
bytn=collections.defaultdict(list)
cnt=collections.Counter(r[5] for r in runs)
for v,(tn,st) in V.items(): bytn[tn].append(v)
multi=[(tn,vs) for tn,vs in bytn.items() if len(vs)>1]
print('trains with >1 variant',len(multi))
share=np.mean([max(cnt[v] for v in vs)/sum(cnt[v] for v in vs) for tn,vs in multi]); print('mean share of the main variant',share)
for tn,vs in multi[:6]: print(tn,[(cnt[v],len(V[v][1]),V[v][1][:3]) for v in vs])
