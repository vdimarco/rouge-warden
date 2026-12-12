import json, numpy as np
from PIL import Image
exec(open('an2.py').read().split('info = json.load')[0])
info=json.load(open(f'{R}/info.json'))
pal=json.load(open(f'{R}/palette.json'))
AMBER={'#ffb347','#ffd27a','#fff1c9','#e8a15a','#c8703f','#9c4a2f','#5a2e22','#ff6a1f','#ffb02e','#fff0c0'}
TEAL={'#5ff2e0','#c8fff4','#3d818c','#5fa8c0','#a8e0e8','#2f6a8a'}
out={}
for sc in ['lane-dusk','night','day','clash-night']:
    f=load(sc+'-final'); nl=load(sc+'-nolights'); nr=load(sc+'-normal'); ed=load(sc+'-edges')
    oid=nr[:,:,3]; mat=nr[:,:,2]; H,W=oid.shape; r={}
    lab=oklab(f[:,:,:3].astype(float)); labn=oklab(nl[:,:,:3].astype(float))
    pool=np.any(f[:,:,:3]!=nl[:,:,:3],axis=2)&(oid<=2)&(ed[:,:,0]==0)
    hexs=np.array([hx(c) for c in f[pool]])
    r['pool_px']=int(pool.sum()); r['pool_share_frame']=round(float(pool.mean()),3)
    r['pool_amber_share']=round(float(np.isin(hexs,list(AMBER)).mean()),3)
    r['pool_teal_share']=round(float(np.isin(hexs,list(TEAL)).mean()),3)
    r['pool_violet_share']=round(float(np.isin(hexs,['#b07aff','#6a4a9a','#3c2a5a']).mean()),3)
    dark=pool&(lab[...,0]<labn[...,0]-0.01)
    r['pool_px_darker_with_light_on']=int(dark.sum())
    u,n=np.unique(hexs,return_counts=True); o=np.argsort(-n)[:8]; r['pool_top']=[f'{u[i]} {n[i]}' for i in o]
    # grass pool hue: ground px (id1) lit, unlit color is green
    # props (10..39) interior vs ground
    unit=(mat&128)>0
    prop=(oid>=10)&(oid<40)&(~unit)&(ed[:,:,0]==0)
    g=(oid==1)&(ed[:,:,0]==0)&(~pool)
    gu,gn=np.unique(f[g][:,:3],axis=0,return_counts=True); gmode=gu[np.argmax(gn)]
    r['ground_mode']=hx(gmode)
    pv=f[prop][:,:3]; r['prop_interior_px']=int(prop.sum())
    r['prop_interior_same_as_ground_mode']=round(float(np.all(pv==gmode,axis=1).mean()),3)
    dLp=np.abs(lab[...,0][prop].mean()-lab[...,0][g].mean()); r['prop_vs_ground_dL']=round(float(dLp),3)
    pu,pn=np.unique(pv,axis=0,return_counts=True); o=np.argsort(-pn)[:5]; r['prop_top']=[f'{hx(pu[i])} {pn[i]}' for i in o]
    # light foam/lines touching bridge (2) or ring (3)
    light=lab[...,0]>0.85
    nb23=np.zeros_like(light)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        s=np.roll(np.roll(oid,dy,0),dx,1); nb23|=(s==2)|(s==3)
    hs=np.array([hx(c) for c in f.reshape(-1,4)]).reshape(H,W)
    foam=np.isin(hs,['#e8fbff','#a8e0e8'])
    r['foam_px_total']=int(foam.sum()); r['foam_px_next_to_bridge_or_ring']=int((foam&nb23).sum())
    r['light_px_L>0.85_next_to_bridge_or_ring_not_emissive']=int((light&nb23&(oid!=3)).sum())
    # unit speckle: unit interior px differing from all 4 neighbours
    ui=unit&(ed[:,:,0]==0); c=f[:,:,:3].astype(int); iso=np.ones_like(ui)
    for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
        iso&=np.any(c!=np.roll(np.roll(c,dy,0),dx,1),axis=2)
    r['unit_interior_px']=int(ui.sum()); r['unit_isolated_share']=round(float((iso&ui).sum()/max(ui.sum(),1)),3)
    r['ground_isolated_share']=round(float((iso&g).sum()/max(g.sum(),1)),3)
    # ground mean L (non-pool)
    r['ground_unlit_L']=round(float(lab[...,0][g].mean()),3)
    # unit contrast vs local ground (clash): per unit id
    if sc=='clash-night':
        res=[]
        for i in np.unique(oid[unit]):
            m=(oid==i)&ui
            if m.sum()<8: continue
            ys,xs=np.nonzero(m); y0,y1,x0,x1=ys.min()-4,ys.max()+5,xs.min()-4,xs.max()+5
            box=np.zeros_like(m); box[max(y0,0):y1,max(x0,0):x1]=True; bg=box&(oid<=2)
            if bg.sum()<5: continue
            res.append(float(lab[...,0][m].mean()-lab[...,0][bg].mean()))
        res=np.array(res); r['units']=len(res); r['unit_dL_lt_0.08']=int((np.abs(res)<0.08).sum()); r['unit_dL_min_abs']=round(float(np.abs(res).min()),3); r['unit_dL_median']=round(float(np.median(res)),3)
    out[sc]=r
# full-screen colors incl UI
from PIL import Image
for nm in ['lane-dusk-high','night-high','day-high','clash-night-high','title']:
    p=f'/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/{nm}-1280x720.png' if nm!='title' else '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/title-1280x720.png'
    a=np.array(Image.open(p).convert('RGB')); u=np.unique(a.reshape(-1,3),axis=0)
    off=[hx(x) for x in u if hx(x) not in pal]
    out.setdefault('screens',{})[nm]={'colors':len(u),'off_palette':off}
json.dump(out,open(f'{R}/metrics4.json','w'),indent=1)
for k,v in out.items():
    print('==',k); [print('  ',a,b) for a,b in v.items()]
# reference mean L
for ref in ['style/A-01-battlefield','places/mood-3-dusk','places/mood-4-night','places/mood-2-day']:
    a=np.array(Image.open(f'/home/user/rouge-warden/games/hollow-crown/refs/locked/{ref}.webp').convert('RGB')).astype(float)
    print(ref,'mean L',round(float(oklab(a)[...,0].mean()),3))
for sc in ['lane-dusk','night','day','clash-night']:
    f=load(sc+'-final'); print(sc,'frame mean L',round(float(oklab(f[:,:,:3].astype(float))[...,0].mean()),3))
