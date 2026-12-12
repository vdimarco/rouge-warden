exec(open('an2.py').read().split('info = json.load')[0])
for sc in ['lane-dusk','night','day','clash-night']:
    f=load(sc+'-final'); nr=load(sc+'-normal'); ed=load(sc+'-edges'); oid=nr[:,:,3]; unit=(nr[:,:,2]&128)>0
    L=oklab(f[:,:,:3].astype(float))[...,0]; H,W=oid.shape
    tot=ok=0; same=0
    for y,x in zip(*np.nonzero(unit[1:-1,1:-1])):
        y+=1;x+=1
        for dy,dx in ((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx
            if oid[yy,xx]==oid[y,x]: continue
            iy,ix=y-dy,x-dx
            if not(0<=iy<H and 0<=ix<W) or oid[iy,ix]!=oid[y,x] or ed[iy,ix,0]>0: break
            tot+=1
            if L[y,x]<L[iy,ix]-0.005 and L[y,x]<=L[yy,xx]+0.02: ok+=1
            elif abs(L[y,x]-L[iy,ix])<0.005: same+=1
            break
    # unit height
    hs=[]
    for i in np.unique(oid[unit]):
        ys,xs=np.nonzero(oid==i); hs.append(int(ys.max()-ys.min()+1))
    print(sc,'border px with interior inside-neighbour',tot,'darker than inside & not lighter than ground',round(ok/max(tot,1),3),'same as inside',same,'unit heights',sorted(hs))
