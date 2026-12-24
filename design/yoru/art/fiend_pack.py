"""fiend_pack.py  1体ずつ立たせる悪魔の絵を、灰色の1枚（4×4、1マス512）にまとめて public/karu/fiend.webp に出す。リポジトリの直下で実行する。並びは src/lib/karu/figures.ts の FIEND"""
import cv2,numpy as np,sys,os
from PIL import Image
G='/tmp/kari/g/'; PICK=dict(x.split('=') for x in sys.argv[1:]) # 種類/番号=候補 で差し替える
SRC=['dfoe/00','dfoe/01','dfoe/02','dfoe/03','dfoe/04','dfoe/05','dfoe/06','dfoe/11','dfoe/09','dfoe/17','dfoe/12','dfoe/14','dfoe/20','dfoe/21','dfoe/22','dboss/27']
W=512; sheet=np.zeros((W*4,W*4,4),np.uint8)
for i,k in enumerate(SRC):
    im=cv2.imread(f'{G}{k}_{PICK.get(k,"0")}.png',-1)
    if im is None: print('無い',k); continue
    im=im.astype(np.float32); a=im[...,3]; n,lab,st,_=cv2.connectedComponentsWithStats((a>60).astype(np.uint8)); keep=np.zeros(a.shape,np.uint8)
    for c in range(1,n):
        if st[c,4]>st[1:,4].max()*.03: keep|=(lab==c).astype(np.uint8)
    a=a*cv2.dilate(keep,np.ones((5,5),np.uint8)); l=cv2.cvtColor(im[...,:3].astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32); lo,hi=np.percentile(l[a>200],[2,99]); l=np.clip((l-lo)/(hi-lo),0,1)**.85*255
    ys,xs=np.where(a>40); l,a=l[ys.min():ys.max()+1,xs.min():xs.max()+1],a[ys.min():ys.max()+1,xs.min():xs.max()+1]; h,w=l.shape; s=min((W-26)/h,(W-24)/w); q=cv2.resize(np.dstack([l*a/255,a]),(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA); o=np.zeros((W,W,2),np.float32); y=W-8-q.shape[0]; x=(W-q.shape[1])//2; o[y:y+q.shape[0],x:x+q.shape[1]]=q
    v=np.where(o[...,1]>0,o[...,0]/np.maximum(o[...,1],1)*255,0); r,c=divmod(i,4); sheet[r*W:r*W+W,c*W:c*W+W]=np.dstack([v,v,v,o[...,1]]).clip(0,255).astype(np.uint8)
Image.fromarray(sheet).save('public/karu/fiend.webp',quality=86,method=5,exact=True)
v=sheet.astype(float); a=v[...,3:]/255; cv2.imwrite('/tmp/kari/fiend.jpg',cv2.resize((v[...,:3]*a+70*(1-a)).astype(np.uint8),(1200,1200),interpolation=cv2.INTER_AREA))
