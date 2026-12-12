import json, numpy as np, math
exec(open('an2.py').read().split('info = json.load')[0])
info=json.load(open(f'{R}/info.json'))
pc=math.cos(math.radians(50)); ps=math.sin(math.radians(50))
for sc in ['lane-dusk','night','day']:
    f=load(sc+'-final'); ed=load(sc+'-edges'); nr=load(sc+'-normal'); oid=nr[:,:,3]
    H,W=f.shape[:2]; cam=info[sc]['cam']; t=cam['texelWorld']; cx=cam['target'][0]; cy=-cam['target'][1]*ps
    lab=oklab(f[:,:,:3].astype(float)); chroma=np.hypot(lab[...,1],lab[...,2])
    hal=ed[:,:,3]>0
    print(sc,'halo px',hal.sum(),'grey share (C<0.03)',round(float((chroma[hal]<0.03).mean()),3))
    # river region
    Y,X=np.mgrid[0:H,0:W]
    camX=cx+(X-1-(W-2)/2)*t; camY=cy-(Y-1-(H-2)/2)*t
    y=-0.25; z=(y*pc-camY)/ps; x=camX
    # dist to river line x=z (40..88)
    d=np.abs(x-z)/math.sqrt(2)
    riv=(d<1.9)&(oid==1)&(ed[:,:,0]==0)
    u,n=np.unique(f[riv][:,:3],axis=0,return_counts=True); o=np.argsort(-n)
    print('  river px',riv.sum(),'colors>=2%',int((n>=0.02*n.sum()).sum()),[hx(u[j])+' '+str(n[j]) for j in o[:6]])
    shore=(d>1.9)&(d<2.6)&(oid==1)
    u,n=np.unique(f[shore][:,:3],axis=0,return_counts=True); o=np.argsort(-n)
    print('  shore band', [hx(u[j])+' '+str(n[j]) for j in o[:5]], 'foam #e8fbff/#a8e0e8 px', int(sum(n[k] for k in range(len(u)) if hx(u[k]) in ('#e8fbff','#a8e0e8'))))
    # lane region
    dl=np.abs(x+z-128)/math.sqrt(2)
    lane=(dl<1.6)&(oid==1)&(d>3)&(ed[:,:,0]==0)
    off=(dl>3)&(dl<6)&(oid==1)&(d>3)
    print('  lane L mean',round(float(lab[...,0][lane].mean()),3),'beside-lane L mean',round(float(lab[...,0][off].mean()),3), 'lane px',lane.sum())
    w=(oid==4); g=(oid==1)
    print('  watch L mean',round(float(lab[...,0][w].mean()),3),'ground L mean',round(float(lab[...,0][g].mean()),3),'watch chroma',round(float(chroma[w].mean()),3))
    ring=(oid==3); print('  ring L mean',round(float(lab[...,0][ring].mean()),3),'ring px',ring.sum())
