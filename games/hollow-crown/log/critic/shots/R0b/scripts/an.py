import json, numpy as np, sys, os
from PIL import Image
R = '/tmp/claude-0/s/880271028283/scratchpad/rawb'
OUT = '/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b'
def load(n):
    m = json.load(open(f'{R}/{n}.json'))
    a = np.frombuffer(open(f'{R}/{n}.bin','rb').read(), np.uint8).reshape(m['h'], m['w'], 4)
    return a[::-1].copy(), m   # GL rows are bottom-up
pal = json.load(open(f'{R}/palette.json'))
P = np.array([[int(h[i:i+2],16) for i in (1,3,5)] for h in pal])
Pset = set(map(tuple, P))
res = {}
def colors(img):
    c = img[1:-1,1:-1,:3].reshape(-1,3)
    u, n = np.unique(c, axis=0, return_counts=True)
    return u, n
def lum(c): return 0.2126*c[...,0]+0.7152*c[...,1]+0.0722*c[...,2]
for sc in ['lane-dusk','clash-night','day','dusk','night']:
    f,_ = load(sc+'-final'); Image.fromarray(f[:,:,:3]).resize((f.shape[1]*3,f.shape[0]*3),Image.NEAREST).save(f'{OUT}/{sc}-lowres-x3.png')
    r = {}
    u,n = colors(f); r['colors_final'] = len(u)
    r['colors_final_ge0.1pct'] = int((n >= 0.001*n.sum()).sum())
    inpal = np.array([tuple(x) in Pset for x in u]); r['share_palette_px'] = float(n[inpal].sum()/n.sum())
    r['offpal_colors'] = [ '#%02x%02x%02x'%tuple(x) for x in u[~inpal]][:10]
    nop,_ = load(sc+'-nopal'); u2,n2 = colors(nop); r['colors_palette_off'] = len(u2)
    # palette usage
    r['palette_used'] = int(inpal.sum())
    # outline check on units: material flag 128 in normal pass B channel
    nr,_ = load(sc+'-normal'); mat = nr[:,:,2]; oid = nr[:,:,3]
    unit = (mat & 128) > 0
    H,W = unit.shape
    # silhouette border pixel: unit pixel with a 4-neighbor that is not the same object
    L = lum(f[:,:,:3].astype(float))
    border = 0; ok = 0; light_out=0
    noo,_ = load(sc+'-noout'); Ln = lum(noo[:,:,:3].astype(float))
    # Outline is drawn outside or inside? measure: pixels whose final differs from no-outline frame = outline pixels
    diff = np.any(f[:,:,:3]!=noo[:,:,:3],axis=2)
    r['outline_px'] = int(diff.sum())
    # unit border: unit pixels adjacent (4-n) to a pixel of another id
    ys,xs = np.nonzero(unit[1:-1,1:-1]); ys+=1; xs+=1
    bad_examples=[]
    for y,x in zip(ys,xs):
        me = oid[y,x]
        nb = [(y-1,x),(y+1,x),(y,x-1),(y,x+1)]
        outs = [(yy,xx) for yy,xx in nb if oid[yy,xx]!=me]
        if not outs: continue
        border += 1
        # inside neighbor: opposite of an outside neighbor
        yy,xx = outs[0]; iy,ix = 2*y-yy, 2*x-xx
        # border pixel must be darker than inside and not lighter than ground (outside)
        if L[y,x] < L[iy,ix] and L[y,x] <= L[yy,xx]: ok += 1
        elif len(bad_examples)<5: bad_examples.append((int(x),int(y),f[y,x,:3].tolist(),f[iy,ix,:3].tolist(),f[yy,xx,:3].tolist()))
    r['unit_border_px'] = border; r['unit_outline_ok'] = ok/max(border,1); r['unit_outline_bad_examples']=bad_examples
    # outline pixels lighter than both neighbors (any object): among diff pixels, compare to no-outline value
    lighter = diff & (L > Ln + 2)
    r['outline_px_lighter_than_unoutlined'] = int(lighter.sum())
    if lighter.sum():
        uu,nn = np.unique(f[lighter][:,:3],axis=0,return_counts=True); o=np.argsort(-nn)[:5]
        r['light_outline_colors'] = ['#%02x%02x%02x x%d'%(*uu[i],nn[i]) for i in o]
    # glow halo: pixels changed by glow vs emissive mask
    ng,_ = load(sc+'-noglow'); gd = np.any(f[:,:,:3]!=ng[:,:,:3],axis=2)
    al,_ = load(sc+'-albedo'); emis = al[:,:,3] > 0
    r['glow_changed_px'] = int(gd.sum()); r['emissive_px'] = int(emis.sum())
    if gd.sum() and emis.sum():
        # chebyshev distance from each glow pixel to nearest emissive pixel (brute force via dilation)
        dist = np.full(emis.shape, 99); cur = emis.copy(); d=0; dist[cur]=0
        while d < 30:
            d+=1; nxt = cur.copy()
            nxt[1:,:]|=cur[:-1,:]; nxt[:-1,:]|=cur[1:,:]; nxt[:,1:]|=cur[:,:-1]; nxt[:,:-1]|=cur[:,1:]
            nxt[1:,1:]|=cur[:-1,:-1]; nxt[:-1,:-1]|=cur[1:,1:]; nxt[1:,:-1]|=cur[:-1,1:]; nxt[:-1,1:]|=cur[1:,:-1]
            dist[nxt & ~cur] = d; cur = nxt
        gdists = dist[gd]
        r['glow_dist_hist'] = {int(k):int(v) for k,v in zip(*np.unique(np.minimum(gdists,31),return_counts=True))}
        r['glow_px_beyond_2'] = int((gdists>2).sum()); r['glow_max_dist'] = int(gdists.max())
    # light pools: diff lights on/off -> pools
    nl,_ = load(sc+'-nolights')
    pool = np.abs(L - lum(nl[:,:,:3].astype(float))) > 3
    r['pool_px'] = int(pool.sum())
    res[sc] = r
    # dither block check: count 2x2 checker patterns in final (a pixel differs from its 4 neighbours, which equal each other diagonally)
    g = f[:,:,:3].astype(int); c = g[1:-1,1:-1]
    eqd = np.all(g[:-2,:-2]==g[2:,2:],axis=2)&np.all(g[:-2,1:-1]==g[2:,1:-1],axis=2)
    checker = np.all(g[1:-1,1:-1]!=g[1:-1,2:],axis=2)&np.all(g[1:-1,2:]==g[2:,1:-1],axis=2)&np.all(g[1:-1,1:-1]==g[2:,2:],axis=2)
    r['checker_px_share'] = float(checker.mean())
json.dump(res, open(f'{R}/metrics.json','w'), indent=1)
for k,v in res.items():
    print('==',k); [print('  ',a,b) for a,b in v.items()]
