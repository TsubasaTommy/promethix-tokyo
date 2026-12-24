"""bg_out.py 場所=候補[:地平線の行[:sky]] ... : 場所の遠景を、地平線をそろえて切り、OUT/bg/ へ出す。sky を付けると、空を抜いて月と雲が見えるようにする（リポジトリの直下で実行）"""
import sys,os,cv2,numpy as np
from PIL import Image
G=os.environ.get('GEN','/tmp/kari/g/'); O=os.environ.get('OUT','public/karu/')
for x in sys.argv[1:]:
    i,c=x.split('='); c,*h0=c.split(':'); clear='sky' in h0; h0=[v for v in h0 if v!='sky']; im=cv2.imread(f'{G}dbg/{int(i):02d}_{c}.png')[...,:3]; h,w=im.shape[:2]; r=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY).astype(np.float32).mean(1); d=r[:-24]-r[24:]; d[:int(h*.55)]=-9; hor=int(h0[0]) if h0 else int(d.argmax())+8
    a=im[:hor].astype(np.float32); k=max(1,512/hor)
    if k>1: a=cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); q=(a.shape[1]-w)//2; a=a[-512:,q:q+w]
    else: a=a[hor-512:]
    al=np.full(a.shape[:2],255,np.float32)
    if clear: # 上の端から、色の近い所を塗りつぶすように抜く
        g=cv2.bilateralFilter(a.clip(0,255).astype(np.uint8),7,18,7); m=np.zeros((514,w+2),np.uint8)
        for X in range(0,w,24):
            if not m[1,X+1]: cv2.floodFill(g.copy(),m,(X,0),0,(2,2,2),(2,2,2),4|cv2.FLOODFILL_MASK_ONLY|(255<<8))
        al=255-cv2.GaussianBlur(cv2.morphologyEx(m[1:-1,1:-1],cv2.MORPH_CLOSE,np.ones((5,5),np.uint8)),(0,0),1.1).astype(np.float32)
    b=np.dstack([a[...,::-1],al]).clip(0,255).astype(np.uint8); Image.fromarray(b).save(f'{O}bg/{int(i):02d}.webp',quality=84,method=5,exact=True); print(i,hor,a.shape)
