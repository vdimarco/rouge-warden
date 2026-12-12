exec(open('an2.py').read().split('info = json.load')[0])
tint={'day':'#34406e','night':'#0b0e24'}
for sc in ['day','night']:
    a=load(sc+'-sh'); b=load(sc+'-nosh'); nr=load(sc+'-normal') if sc=='night' else load('day-normal')
    oid=nr[:,:,3]
    m=np.any(a[:,:,:3]!=b[:,:,:3],axis=2)&(oid==1)
    A=oklab(a[m][:,:3].astype(float)); B=oklab(b[m][:,:3].astype(float))
    t=oklab(np.array([[int(tint[sc][i:i+2],16) for i in (1,3,5)]],float))[0]
    # does the shadow move toward the tint in a,b (hue), beyond plain darkening?
    dirv=t[1:]-B[:,1:]; mv=A[:,1:]-B[:,1:]
    proj=(dirv*mv).sum(1)/np.maximum(np.linalg.norm(dirv,axis=1),1e-6)
    hb=np.degrees(np.arctan2(B[:,2],B[:,1])); ha=np.degrees(np.arctan2(A[:,2],A[:,1])); dh=(ha-hb+180)%360-180
    pairs=set(zip(map(hx,b[m]),map(hx,a[m])))
    from collections import Counter
    c=Counter(zip(map(hx,b[m]),map(hx,a[m]))).most_common(6)
    print(sc,'shadow px',int(m.sum()),'dL',round(float((A[:,0]-B[:,0]).mean()),3),'ab move toward tint (mean)',round(float(proj.mean()),4),'share moving toward tint',round(float((proj>0.005).mean()),3),'hue shift median deg',round(float(np.median(dh)),1),'pairs',c)
