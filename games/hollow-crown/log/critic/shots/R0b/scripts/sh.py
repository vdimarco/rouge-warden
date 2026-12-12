import json, numpy as np
R='/tmp/claude-0/s/880271028283/scratchpad/rawb'
fr=[]
for k in range(12):
    m=json.load(open(f'{R}/shim-{k}.json')); a=np.frombuffer(open(f'{R}/shim-{k}.bin','rb').read(),np.uint8).reshape(m['h'],m['w'],4)[::-1]
    fr.append((m,a[:,:,:3].astype(int)))
t=1/14
tot=0; bad=0
for k in range(1,12):
    (m0,a0),(m1,a1)=fr[k-1],fr[k]
    best=None
    for dx in range(-3,4):
        for dy in range(-3,4):
            B=12
            A=a0[B:-B,B:-B]; Bm=a1[B+dy:a1.shape[0]-B+dy, B+dx:a1.shape[1]-B+dx]
            mis=np.any(A!=Bm,axis=2).mean()
            if best is None or mis<best[0]: best=(mis,dx,dy,np.any(A!=Bm,axis=2).sum(),A.shape[0]*A.shape[1])
    print(k, m1['snapped'], [round(v,3) for v in m1['frac']], 'best shift',best[1:3],'mismatch px',best[3],'of',best[4], round(best[0]*100,3),'%')
    tot+=best[4]; bad+=best[3]
print('total mismatch share', bad/tot)
from PIL import Image
for k in (2,6):
    (m0,a0),(m1,a1)=fr[k-1],fr[k]; B=12; dx,dy=0,1
    A=a0[B:-B,B:-B]; Bm=a1[B+dy:a1.shape[0]-B+dy, B+dx:a1.shape[1]-B+dx]
    mm=np.any(A!=Bm,axis=2); ys,xs=np.nonzero(mm)
    print(k,'rows',np.percentile(ys+B,[0,25,50,75,100]),'cols',np.percentile(xs+B,[0,25,50,75,100]))
    img=a1.astype(np.uint8).copy(); img[ys+B+dy,xs+B+dx]=[255,0,255]
    Image.fromarray(img).resize((img.shape[1]*3,img.shape[0]*3),Image.NEAREST).save(f'/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/shim{k}.png')
