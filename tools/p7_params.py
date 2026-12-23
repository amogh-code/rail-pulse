# Stage 7: fastest realistic running and dwell times, shared trainsets, platform counts. Learned from runs up to END.
import duckdb, polars as pl, numpy as np, pickle, collections, sys
END=sys.argv[1] if len(sys.argv)>1 else '2026-11-30'
c=duckdb.connect('work/build/base.duckdb',read_only=True); c.execute('set threads=4')
CLS="case when cat in ('RAJ','SHT','VNDB','VNDS','VNDM','DRNT','TEJ','GBR','JSH') then 0 when cat in ('SUF','MEX','AMTB','TOD','TRST','PEXP') then 1 else 2 end"
c.execute(f"""create temp table h as with t as (select tn,{CLS} cls,d,seq,s,sd,ad,dr,sa,aa,ar,lead(s) over w ns, lead(sa) over w nsa, lead(aa) over w na, lead(ar) over w nr
 from stops where st in ('completed','partially_cancelled','diverted','incomplete') and d<='{END}' window w as (partition by tn,d order by seq))
 select *, na-ad run, nsa-sd srun, ad-sd late, ad-aa dwell, sd-sa sdwell from t""")
Q=[.1,.25,.4,.55]
def tab(sql): return c.execute(sql).fetchall()
tr=tab(f"select tn,s,ns,count(*),quantile_cont(run,{Q}),median(srun) from h where dr and nr and run>0 and run<900 and late>=6 group by 1,2,3")
po=tab(f"select cls,s,ns,count(*),quantile_cont(run,{Q}) from h where dr and nr and run>0 and run<900 and late>=6 group by 1,2,3")
dw=tab(f"select tn,s,count(*),quantile_cont(dwell,{Q}) from h where ar and dr and dwell>=0 and dwell<240 and aa+sdwell>=sd-2 and sdwell is not null group by 1,2")
print(len(tr),len(po),len(dw))
r=np.array([x[4]/np.array(max(x[5],1)) if False else [q/max(x[5],1) for q in x[4]] for x in tr if x[3]>=10]); print('run/schedule by quantile',np.median(r,0),np.mean(r,0))
RUN={(a,b,e):(n,q) for a,b,e,n,q,_ in tr}; POOL={(a,b,e):(n,q) for a,b,e,n,q in po}; DW={(a,b):(n,q) for a,b,n,q in dw}
# shared trainsets: B leaves from where A ended. A true pair never has B leaving before A is in.
ends=c.execute(f"""with t as (select tn,cat,d,seq,s,sd,ad,dr,sa,aa,ar,row_number() over (partition by tn,d order by seq) r1,row_number() over (partition by tn,d order by seq desc) r2 from stops where st='completed' and d<='{END}')
select tn,any_value(cat),d,max(case when r1=1 then s end) o,max(case when r1=1 then sd end) sd,max(case when r1=1 and dr then ad end) ad,max(case when r2=1 then s end) e,max(case when r2=1 then sa end) sa,max(case when r2=1 and ar then aa end) aa from t group by 1,3""").fetchall()
import datetime
D0=datetime.date(2026,10,1); O=collections.defaultdict(dict);A=collections.defaultdict(dict);info={}
for tn,cat,d,o,sd,ad,e,sa,aa in ends:
    k=(d-D0).days
    if sd is None or sa is None: continue
    info[tn]=(cat,o,e)
    O[(o,tn)][k]=(k*1440+sd,None if ad is None else k*1440+ad); A[(e,tn)][k]=(k*1440+sa,None if aa is None else k*1440+aa)
near={'NDLS':'D','DLI':'D','NZM':'D','ANVT':'D','DEE':'D','HWH':'K','SDAH':'K','KOAA':'K','SHM':'K','SRC':'K','CSMT':'M','LTT':'M','DR':'M','PNVL':'M','BDTS':'M2','MMCT':'M2','DDR':'M2','SBC':'B','YPR':'B','SMVB':'B','MAS':'C','MS':'C','TBM':'C','LKO':'L','LJN':'L','PNBE':'P','PPTA':'P','RJPB':'P','DNR':'P','SC':'H','HYB':'H','KCG':'H','CHZ':'H'}
arrAt=collections.defaultdict(list)
for (e,tn) in A: arrAt[e].append(tn)
def fam(x): return 'SUB' if x in('SUB','EMU') else 'L' if x in ('MEMU','DMU','PAS') else x
links=[]
for (o,b),dep in O.items():
    cb=fam(info[b][0]); best=None
    for a in arrAt[o]:
        if a==b or fam(info[a][0])!=cb: continue
        arr=A[(o,a)]; tests=viol=hit=0; mis=[]; gaps=[]
        # which earlier run feeds it: the latest one scheduled to be in at least 20 min before
        for k,(sd,ad) in dep.items():
            cand=[arr[j] for j in range(k-3,k+1) if j in arr and 20<=sd-arr[j][0]<=1800]
            if not cand: continue
            sa,aa=max(cand); gaps.append(sd-sa)
            if ad is None or aa is None: continue
            tests+=1
            if ad<aa+8: viol+=1
            if aa+20>sd:
                if ad>=aa+8 and ad-(aa+20)<120: hit+=1
        if tests<5: continue
        pair=abs(int(a)-int(b))==1
        cov=len(gaps)/len(dep)
        score=hit*2-viol*6+(4 if pair else 0)+(1 if cov>.9 else -3)-np.median(gaps)/600
        if viol<=0.03*tests and cov>.6 and (hit>=2 or (pair and viol==0)):
            if best is None or score>best[0]: best=(score,a,b,o,float(np.median(gaps)),tests,hit,viol,pair)
    if best: links.append(best)
print('links',len(links),'pairs',sum(l[8] for l in links),'hits',sum(l[6] for l in links)); print(collections.Counter(fam(info[l[2]][0]) for l in links))
# one trainset, one next job
byA=collections.defaultdict(list)
for l in links: byA[l[1]].append(l)
keep=[max(v) for v in byA.values()]; print('kept',len(keep)); print(sorted(keep,reverse=True)[:12])
# turnaround needed: how soon after a late arrival the next train leaves
ta=[]
for l in keep:
    if l[6]<2: continue
    for k,(sd,ad) in O[(l[3],l[2])].items():
        c_=[A[(l[3],l[1])][j] for j in range(k-3,k+1) if j in A[(l[3],l[1])] and 20<=sd-A[(l[3],l[1])][j][0]<=1800]
        if c_ and ad and max(c_)[1] and max(c_)[1]+20>sd: ta.append((fam(info[l[2]][0]),ad-max(c_)[1]))
for f in set(x[0] for x in ta):
    q=[x[1] for x in ta if x[0]==f]; 
    if len(q)>20: print(f,len(q),np.percentile(q,[5,10,25,50]))
# platforms: most trains ever seen standing together
pls=c.execute(f"select s, datediff('minute',TIMESTAMP '2026-10-01',d::timestamp)+aa a, datediff('minute',TIMESTAMP '2026-10-01',d::timestamp)+ad b from stops where ar and dr and ad>=aa and ad-aa<180 and d<='{END}'").to_arrow_table() if False else c.sql(f"select s, datediff('minute',TIMESTAMP '2026-10-01',d::timestamp)+aa a, datediff('minute',TIMESTAMP '2026-10-01',d::timestamp)+ad b from (select s,d,aa,ad from stops where ar and dr and ad>=aa and ad-aa<180 and d<='{END}')").to_arrow_table() if False else None
pickle.dump((RUN,POOL,DW,keep,Q),open('work/build/params.pkl','wb'))
