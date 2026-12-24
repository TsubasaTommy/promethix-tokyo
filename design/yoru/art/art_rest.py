# 遠景・武器・大きな相手: 切り抜き、大きさをそろえて public/karu/ に出す
import cv2,numpy as np,glob,os
from PIL import Image
OUT='public/karu/'; [os.makedirs(OUT+d,exist_ok=True) for d in('bg','arms','boss')]
def save(bgra,to,q=86): Image.fromarray(np.dstack([bgra[...,2],bgra[...,1],bgra[...,0],bgra[...,3]]).clip(0,255).astype(np.uint8)).save(OUT+to+'.webp',quality=q,method=5,exact=True)
def pick(d,i): c=[f'/tmp/kari/g/{d}{i:02d}{s}.png' for s in('_c','_b','_11','')]; return next((p for p in c if os.path.exists(p)),None)
FULL={2,3,4,8,10,11,15,16,17} # 月を出さない場所
HOR={} # 地平線の行を手で決めるとき
sheet=[]
for i in range(18):
    p=pick('bg/',i)
    if not p: continue
    im=cv2.imread(p)[...,:3]; h,w=im.shape[:2]; l=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32); r=l.mean(1); d=r[:-24]-r[24:]; d[:int(h*.55)]=-9; hor=HOR.get(i,int(d.argmax())+8)
    a=im[:hor].astype(np.float32); y0=hor-512
    if y0<0: k=512/hor; a=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); c=(a.shape[1]-w)//2; a=a[-512:,c:c+w]
    else: a=a[y0:]
    g=cv2.bilateralFilter(a.astype(np.uint8),7,18,7); m=np.zeros((514,w+2),np.uint8)
    for x in range(0,w,24): 
        if not m[1,x+1]: cv2.floodFill(g.copy(),m,(x,0),0,(2,2,2),(2,2,2),4|cv2.FLOODFILL_MASK_ONLY|(255<<8))
    sky=cv2.morphologyEx(m[1:-1,1:-1],cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)); al=255-cv2.GaussianBlur(sky,(0,0),1.1).astype(np.float32)
    if i in FULL or (al>128).mean()<.05: al[:]=255
    save(np.dstack([a,al]),f'bg/{i:02d}',84); sheet.append((i,hor,a,al))
if sheet:
    v=[np.hstack([a,np.repeat(al[...,None],3,2)]) for _,_,a,al in sheet]; v=[cv2.resize(x,(1000,167),interpolation=cv2.INTER_AREA) for x in v]; v+= [np.zeros_like(v[0])]*(len(v)%2); cv2.imwrite('/tmp/kari/bgs.jpg',np.vstack([np.hstack(v[k:k+2]) for k in range(0,len(v),2)]).astype(np.uint8)); print('地平線',[(i,h) for i,h,_,_ in sheet])
def box(im): a=im[...,3]; ys,xs=np.where(a>30); return im[ys.min():ys.max()+1,xs.min():xs.max()+1]
pre=lambda im:np.dstack([im[...,:3].astype(np.float32)*(im[...,3:]/255.),im[...,3].astype(np.float32)])
def un(q): a=q[...,3:]; return np.dstack([np.where(a>0,q[...,:3]/np.maximum(a,1)*255,0),a[...,0]])
for i in range(10):
    p=pick('weapon_',i)
    if p: q=pre(box(cv2.imread(p,-1))); s=760/q.shape[1]; save(un(cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_AREA)),f'arms/{i:02d}',90)
for i in range(28):
    p=pick('boss/',i)
    if not p: continue
    q=pre(box(cv2.imread(p,-1))); h,w=q.shape[:2]; s=min(950/h,1000/w); q=cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); h,w=q.shape[:2]; o=np.zeros((1024,1024,4),np.float32); o[985-h:985,(1024-w)//2:(1024-w)//2+w]=q; save(un(o),f'boss/{i:02d}',84)
