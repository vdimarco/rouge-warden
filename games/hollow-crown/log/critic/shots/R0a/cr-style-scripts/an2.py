import json, numpy as np, math
R = '/tmp/claude-0/s/880271028283/scratchpad/raw'
def load(n):
    m = json.load(open(f'{R}/{n}.json'))
    a = np.frombuffer(open(f'{R}/{n}.bin','rb').read(), np.uint8).reshape(m['h'], m['w'], 4)
    return a[::-1].copy()
def hx(c): return '#%02x%02x%02x'%tuple(int(v) for v in c[:3])
def oklab(rgb):
    c = rgb/255.0; c = np.where(c<=0.04045, c/12.92, ((c+0.055)/1.055)**2.4)
    l = c@np.array([[0.4122214708,0.2119034982,0.0883024619],[0.5363325363,0.6806995451,0.2817188376],[0.0514459929,0.1073969566,0.6299787005]])
    l = np.cbrt(l)
    return l@np.array([[0.2104542553,1.9779984951,0.0259040371],[0.7936177850,-2.4285922050,0.7827717662],[-0.0040720468,0.4505937099,-0.8086757660]])
info = json.load(open(f'{R}/info.json'))
pc = math.cos(math.radians(50)); ps = math.sin(math.radians(50))
def lamps_dusk():
    # replicate lampsAlong(lane,6,2.6)
    a=(40,88); b=(88,40); dx=b[0]-a[0]; dz=b[1]-a[1]; L=math.hypot(dx,dz); ux,uz=dx/L,dz/L; px,pz=-uz,ux
    def segd(x,z,s):
        (ax,az),(bx,bz)=s; vx,vz=bx-ax,bz-az; t=max(0,min(1,((x-ax)*vx+(z-az)*vz)/(vx*vx+vz*vz))); return math.hypot(x-ax-vx*t,z-az-vz*t)
    out=[]; t=3.0
    while t<L:
        for s in (-1,1):
            x=a[0]+ux*t+px*2.6*s; z=a[1]+uz*t+pz*2.6*s
            if not (segd(x,z,((40,40),(88,88)))<4.2*0.5+1.4 and math.hypot(x-64,z-64)>3.2): out.append((x,z))
        t+=6
    return out
res={}
for sc in ['lane-dusk','night','day','clash-night']:
    f=load(sc+'-final'); nl=load(sc+'-nolights'); nr=load(sc+'-normal'); ed=load(sc+'-edges'); al=load(sc+'-albedo')
    H,W=f.shape[:2]; oid=nr[:,:,3]; r={}
    cam=info[sc]['cam']; t=cam['texelWorld']; cx=cam['target'][0]; cy=-cam['target'][1]*ps
    def proj(x,y,z):
        camY=y*pc-z*ps
        return ((x-cx)/t+(W-2)/2+1, (H-2)/2-(camY-cy)/t+1)
    # ---- pool rings on lamps (lane-dusk scenes only)
    if sc!='clash-night':
        rays=[]; poolcols=[]
        for (x,z) in lamps_dusk():
            sx,sy=proj(x,0,z)
            if not (25<sx<W-25 and 25<sy<H-25): continue
            for ang in range(0,360,30):
                dxu,dyu=math.cos(math.radians(ang)),math.sin(math.radians(ang))
                seq=[]; amb=0
                for k in range(3,70):
                    X=int(round(sx+dxu*k)); Y=int(round(sy+dyu*k))
                    if not(0<=X<W and 0<=Y<H): break
                    if oid[Y,X] not in (1,): seq.append(None); continue
                    if ed[Y,X,0]>0: seq.append(None); continue
                    same=np.all(f[Y,X,:3]==nl[Y,X,:3])
                    if same: amb+=1
                    else: amb=0
                    if amb>=4: break
                    seq.append(None if same else hx(f[Y,X]))
                vals=[s for s in seq if s]
                if len(vals)<6: continue
                # runs of >=2 same color
                runs=[]; prev=None; n=0
                for s in seq:
                    if s==prev: n+=1
                    else:
                        if prev and n>=2: runs.append(prev)
                        prev=s; n=1
                if prev and n>=2: runs.append(prev)
                dedup=[]
                for c in runs:
                    if not dedup or dedup[-1]!=c: dedup.append(c)
                rays.append((len(set(dedup)), len(dedup)))
                poolcols+=vals
        if rays:
            d=np.array([a for a,b in rays]); tr=np.array([b for a,b in rays])
            r['pool_rays']=len(rays); r['pool_distinct_shades_median']=float(np.median(d)); r['pool_distinct_hist']={int(k):int(v) for k,v in zip(*np.unique(d,return_counts=True))}
            r['pool_transitions_median']=float(np.median(tr))
            u,n=np.unique(poolcols,return_counts=True); o=np.argsort(-n)[:8]; r['pool_colors']=[f'{u[i]} {n[i]}' for i in o]
    # ---- ground hue jumps (id 1) between 4-neighbours
    lab=oklab(f[:,:,:3].astype(float)); g=(oid==1)
    hue=np.degrees(np.arctan2(lab[...,2],lab[...,1])); chroma=np.hypot(lab[...,1],lab[...,2])
    pairs=g[:,:-1]&g[:,1:]; diff=np.any(f[:,:-1,:3]!=f[:,1:,:3],axis=2)&pairs
    dh=np.abs((hue[:,:-1]-hue[:,1:]+180)%360-180); chrom=(chroma[:,:-1]>0.03)&(chroma[:,1:]>0.03)
    r['ground_color_steps']=int(diff.sum()); r['ground_steps_hue_jump_gt90']=float(((dh>90)&diff&chrom).sum()/max(diff.sum(),1))
    dL=np.abs(lab[:,:-1,0]-lab[:,1:,0])
    r['ground_steps_hue_jump_gt90_with_dL_lt0.05']=float(((dh>90)&diff&chrom&(dL<0.05)).sum()/max(diff.sum(),1))
    u,n=np.unique(f[g][:,:3],axis=0,return_counts=True); r['ground_colors']=len(u)
    # ---- halo colors
    hal=ed[:,:,3]>0
    if hal.sum():
        u,n=np.unique(f[hal][:,:3],axis=0,return_counts=True); o=np.argsort(-n)[:6]; r['halo_px']=int(hal.sum()); r['halo_colors']=[f'{hx(u[i])} {n[i]}' for i in o]
    # ---- rim pixels
    rim=ed[:,:,1]>0; r['rim_px']=int(rim.sum())
    if rim.sum():
        u,n=np.unique(f[rim][:,:3],axis=0,return_counts=True); o=np.argsort(-n)[:6]; r['rim_colors']=[f'{hx(u[i])} {n[i]}' for i in o]
        rimg=rim & (oid==1); r['rim_on_ground_px']=int(rimg.sum())
    # ---- outline colors (world r=255, unit r=128)
    for nm,val in (('world',255),('unit',128)):
        m=np.abs(ed[:,:,0].astype(int)-val)<20
        if m.sum():
            u,n=np.unique(f[m][:,:3],axis=0,return_counts=True); o=np.argsort(-n)[:5]; r[f'outline_{nm}_px']=int(m.sum()); r[f'outline_{nm}_colors']=[f'{hx(u[i])} {n[i]}' for i in o]
            Lm=oklab(f[m][:,:3].astype(float))[:,0]; r[f'outline_{nm}_L_max']=float(Lm.max())
    # ---- unit outline coverage: unit border pixels (next to other id) flagged as outline
    unit=(nr[:,:,2]&128)>0
    nb=np.zeros_like(unit)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        sh=np.roll(np.roll(oid,dy,0),dx,1); nb|=(sh!=oid)
    border=unit&nb; border[0,:]=border[-1,:]=border[:,0]=border[:,-1]=False
    flagged=border&(ed[:,:,0]>0)
    r['unit_border']=int(border.sum()); r['unit_border_outlined']=float(flagged.sum()/max(border.sum(),1))
    # outline not lighter than ground: compare to the outside neighbour (min luma)
    Lf=lab[...,0]; worst=0; cnt=0
    ys,xs=np.nonzero(border)
    for y,x in zip(ys,xs):
        outs=[Lf[y+dy,x+dx] for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)) if oid[y+dy,x+dx]!=oid[y,x]]
        if Lf[y,x]>min(outs)+0.02: cnt+=1
    r['unit_border_lighter_than_ground']=int(cnt)
    # ---- bands per object: distinct colors (>=3% share) on non-edge pixels
    for name,i in (('ground',1),('bridge',2),('ring',3),('watch',4)):
        m=(oid==i)&(ed[:,:,0]==0)&(ed[:,:,1]==0)&(ed[:,:,2]==0)&(ed[:,:,3]==0)
        if m.sum()<30: continue
        u,n=np.unique(f[m][:,:3],axis=0,return_counts=True); o=np.argsort(-n)
        r[f'{name}_colors_ge3pct']=int((n>=0.03*n.sum()).sum()); r[f'{name}_top']=[f'{hx(u[j])} {n[j]}' for j in o[:6]]
    # units bands
    m=unit&(ed[:,:,0]==0)
    if m.sum():
        u,n=np.unique(f[m][:,:3],axis=0,return_counts=True); o=np.argsort(-n); r['unit_inner_colors']=len(u); r['unit_top']=[f'{hx(u[j])} {n[j]}' for j in o[:6]]
    # water
    wm=oid==30
    if wm.sum():
        u,n=np.unique(f[wm][:,:3],axis=0,return_counts=True); o=np.argsort(-n); r['water_px']=int(wm.sum()); r['water_colors_ge2pct']=int((n>=0.02*n.sum()).sum()); r['water_top']=[f'{hx(u[j])} {n[j]}' for j in o[:6]]
    ids,cn=np.unique(oid,return_counts=True); r['ids_top']=[(int(a),int(b)) for a,b in sorted(zip(ids,cn),key=lambda z:-z[1])[:8]]
    res[sc]=r
json.dump(res,open(f'{R}/metrics2.json','w'),indent=1)
for k,v in res.items():
    print('==',k); [print('  ',a,b) for a,b in v.items()]
