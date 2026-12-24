"""kin_pack.py [番号:種 ...] 体に棲みつくものの絵を、灰色の1枚（4×4、1マス256）にまとめて public/karu/kin.webp に出す。既定の種は 11。いまの絵は 13:99 15:12（13 の 99 は、種 12 の絵から地面の草だけを楕円に切り抜いたもの）"""
import cv2,numpy as np,sys,os
from PIL import Image
G='/tmp/kari/g/kin/'; pick=dict((int(a),int(b)) for a,b in (x.split(':') for x in sys.argv[1:])); W=256; sheet=np.zeros((W*4,W*4,4),np.uint8)
for i in range(16):
    p=f'{G}{i:02d}_{pick.get(i,11)}.png'
    if not os.path.exists(p): print('無い',i); continue
    im=cv2.imread(p,-1).astype(np.float32); a=im[...,3]
    n,lab,st,_=cv2.connectedComponentsWithStats((a>60).astype(np.uint8)); keep=np.zeros(a.shape,np.uint8)
    for k in range(1,n):
        if st[k,4]>st[1:,4].max()*.03: keep|=(lab==k).astype(np.uint8)
    a=a*cv2.dilate(keep,np.ones((5,5),np.uint8)); l=cv2.cvtColor(im[...,:3].astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)
    lo,hi=np.percentile(l[a>200],[2,99]); l=np.clip((l-lo)/(hi-lo),0,1)**.85*255; ys,xs=np.where(a>40); l,a=l[ys.min():ys.max()+1,xs.min():xs.max()+1],a[ys.min():ys.max()+1,xs.min():xs.max()+1]
    h,w=l.shape; s=min((W-10)/h,(W-10)/w); q=cv2.resize(np.dstack([l*a/255,a]),(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA); o=np.zeros((W,W,2),np.float32); y=5 if i==6 else (W-q.shape[0])//2 if i in(1,2,5) else W-5-q.shape[0]; x=(W-q.shape[1])//2; o[y:y+q.shape[0],x:x+q.shape[1]]=q
    v=np.where(o[...,1]>0,o[...,0]/np.maximum(o[...,1],1)*255,0); r,c=divmod(i,4); sheet[r*W:r*W+W,c*W:c*W+W]=np.dstack([v,v,v,o[...,1]]).clip(0,255).astype(np.uint8)
Image.fromarray(sheet).save('public/karu/kin.webp',quality=86,method=5)
v=sheet.astype(float); a=v[...,3:]/255; cv2.imwrite('/tmp/kari/kin.jpg',(v[...,:3]*a+90*(1-a)).astype(np.uint8))
