# Stage 5: what the running data says about each section: single line or double, headway, parallel tracks.
# Idea: compare how often two trains are in the same place at the same time on the SAME day with how often
# they would be if one of them were taken from another week. Track that two trains cannot share leaves a hole.
import duckdb, polars as pl, numpy as np, pickle, collections, math, sys
adj,path,hop,hopm,virt=pickle.load(open('work/build/net.pkl','rb'))
c=duckdb.connect('work/build/base.duckdb',read_only=True); c.execute("set threads=4")
END=sys.argv[1] if len(sys.argv)>1 else '2026-11-30'
q=f"""with t as (select tn,cat,d,seq,s,ad,dr, lead(s) over w ns, lead(aa) over w na, lead(ar) over w nr from stops where st in ('completed','partially_cancelled','diverted','incomplete') and d<='{END}' window w as (partition by tn,d order by seq))
select cat, s u, ns v, datediff('day', DATE '2026-10-01', d)*1440+ad dep, datediff('day', DATE '2026-10-01', d)*1440+na arr from t where dr and nr and ad is not null and na is not null and na>=ad and na-ad<240"""
df=pl.from_arrow(c.sql(q).to_arrow_table()); print(df.shape)
el={(a,b) for a in adj for b in adj[a]}
df=df.with_columns(pl.concat_str(['u','v'],separator='|').alias('k'))
ks={f'{a}|{b}' for a,b in el}
df=df.filter(pl.col('k').is_in(list(ks))).sort(['k','dep']); print('direct section runs',df.shape)
G={}
for (k,),g in df.group_by(['k'],maintain_order=True):
    G[k]=(g['dep'].to_numpy().astype(np.int64),g['arr'].to_numpy().astype(np.int64),g['cat'].to_numpy())
DAY=1440
def overlaps(d1,a1,d2,a2,shift):
    # number of pairs whose stay in the section overlaps by at least 2 minutes
    s2=np.sort(d2+shift); e2=np.sort(a2+shift)
    # pairs overlap when d2 < a1-1 and a2 > d1+1
    return int((np.searchsorted(s2,a1-1,'left')-np.searchsorted(e2,d1+1,'right')).clip(0).sum())
LAGS=[7,-7,14,-14,21,-21,28,-28]
H=25
def gaps(x,shift,selfpair):
    y=np.sort(x+shift); lo=np.searchsorted(y,x,'left'); out=np.zeros(H+1)
    for g in range(H+1):
        out[g]=(np.searchsorted(y,x+g,'right')-np.searchsorted(y,x+g,'left')).sum()
    if selfpair: out[0]-=len(x)
    return out
R={}
for k,(d,a,cat) in G.items():
    u,v=k.split('|'); rk=v+'|'+u
    o={}
    if rk in G:
        d2,a2,_=G[rk]
        o['same']=overlaps(d,a,d2,a2,0); o['cross']=np.mean([overlaps(d,a,d2,a2,l*DAY) for l in LAGS])
        # correct for the edge of the window: weeks shifted out of range
        T=max(d.max(),d2.max())-min(d.min(),d2.min()); corr=np.mean([1/max(.3,1-abs(l)*DAY/max(T,1)) for l in LAGS]); o['cross']*=1
        o['cross']=np.mean([overlaps(d,a,d2,a2,l*DAY)/max(.3,1-abs(l)*DAY/max(T,1)) for l in LAGS])
    else: o['same']=o['cross']=0
    T=max(1,d.max()-d.min())
    gs=gaps(d,0,True); gc=np.mean([gaps(d,l*DAY,False)/max(.3,1-abs(l)*DAY/T) for l in LAGS],0)
    as_=np.sort(a); ga=gaps(as_,0,True); gac=np.mean([gaps(as_,l*DAY,False)/max(.3,1-abs(l)*DAY/T) for l in LAGS],0)
    # overtaking: later departure, earlier arrival
    def over(shift):
        dd=d+shift; aa=a+shift; o_=np.argsort(dd); dd=dd[o_]; aa=aa[o_]; n=0
        W=60
        i0=np.searchsorted(dd,d,'right')
        for j in range(12):
            idx=i0+j; ok=idx<len(dd); 
            n+=((dd[np.minimum(idx,len(dd)-1)]>d)&(aa[np.minimum(idx,len(dd)-1)]<a)&ok).sum()
        return n
    o['ov']=int(over(0)); o['ovc']=float(np.mean([over(l*DAY)/max(.3,1-abs(l)*DAY/T) for l in LAGS[:4]]))
    o['gd']=gs; o['gdc']=gc; o['ga']=ga; o['gac']=gac; o['n']=len(d); o['run']=float(np.median(a-d)); o['run10']=float(np.percentile(a-d,10))
    R[k]=o
pickle.dump(R,open('work/build/sections.pkl','wb'))
print('sections with data',len(R),'of',len(el))
x=[(r['same'],r['cross'],k) for k,r in R.items() if r['cross']>=15]
ratio=np.array([a/b for a,b,k in x]); print('two-way evidence on',len(x)); print(np.histogram(ratio,bins=[-.01,.05,.1,.15,.2,.3,.4,.5,.6,.7,.8,.9,1,1.1,1.3,2,9]))
tot=np.sum([r['gd'] for r in R.values()],0); totc=np.sum([r['gdc'] for r in R.values()],0); print('dep pair correlation',np.round(tot/totc,2))
tot=np.sum([r['ga'] for r in R.values()],0); totc=np.sum([r['gac'] for r in R.values()],0); print('arr pair correlation',np.round(tot/totc,2))
print('overtakes',sum(r['ov'] for r in R.values()),sum(r['ovc'] for r in R.values()))
for k in ['CNB|GOY','GOY|PNKD','RN|NVA','NVA|RN','KKW|NGNT','JU|MMC','PLO|LL','ALJN|MXK','BVI|DIC','BSR|NIG','VR|SAH','PLG|UOI','NVS|MRL','BZA|KCC','ET|KRTH','JHS|KRQ','TVC|TVP','KTYM|CGV','ERS|TRTR','PUNE|HDP','GTL|NNR']:
    if k in R: r=R[k]; print(k,r['n'],'opp',r['same'],round(r['cross'],1),'ov',r['ov'],round(r['ovc'],1),'run',r['run'],np.round(r['gd'][:13]/np.maximum(r['gdc'][:13],.1),1))
