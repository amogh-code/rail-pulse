# Stage 9: the file the site loads. One running time per hop (what late trains typically manage), compact units.
import pickle, json, gzip, numpy as np, shutil
head,rel,RQ,DQ=pickle.load(open('build/export.pkl','rb'))
h=dict(head); h.pop('arrays',None)
h['trains']=[[t,'',c,m] for t,_,c,m in head['trains']]
arrs=rel+[('run20',np.minimum(65535,np.round(RQ[:,3]*20)).astype(np.uint16)),('dwell4',np.minimum(255,np.round(DQ[:,3]*4)).astype(np.uint8))]
b=b'';toc=[]
for n,a in arrs:
    while len(b)%4: b+=b'\0'
    toc.append([n,a.dtype.str,len(b),int(a.size)]); b+=a.tobytes()
h['arrays']=toc; j=json.dumps(h,separators=(',',':'),ensure_ascii=False).encode(); j+=b' '*((-len(j)-4)%4)
z=gzip.compress(len(j).to_bytes(4,'little')+j+b,9,mtime=0); open('site/data/india.bin.gz','wb').write(z); print(len(z)/1e6,'MB')
for d in ('2026-12-08','2026-12-11','2026-12-17','2026-12-20'): shutil.copy(f'days/{d}.bin.gz','site/data/')
o=json.load(open('build/heldout.json')); D={}
for x in o:
    if x['nm']!='full': continue
    q=D.setdefault(x['d'],[0,0,0,0])
    for i,k in enumerate(('n','sim','same','zero')): q[i]+=sum(x[k])
json.dump({'days':[[int(d),q[0]]+[round(v/q[0],1) for v in q[1:]] for d,q in sorted(D.items())]},open('site/data/heldout.json','w'))
