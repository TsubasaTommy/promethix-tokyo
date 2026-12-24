"""boss_out.py 番号=候補[f] ...（f は左右を返す） : 大きな相手の絵を、余白を切り、足もとをそろえて OUT/boss/ へ出す（リポジトリの直下で実行）"""
import sys,os,cv2,numpy as np
from PIL import Image
G=os.environ.get('GEN','/tmp/kari/g/'); O=os.environ.get('OUT','public/karu/')
pre=lambda im:np.dstack([im[...,:3].astype(np.float32)*(im[...,3:]/255.),im[...,3].astype(np.float32)])
def un(q): a=q[...,3:]; return np.dstack([np.where(a>0,q[...,:3]/np.maximum(a,1)*255,0),a[...,0]])
for x in sys.argv[1:]:
    i,c=x.split('='); f=c.endswith('f'); c=c.rstrip('f'); im=cv2.imread(f'{G}dboss/{int(i):02d}_{c}.png',-1); im=im[:,::-1] if f else im; a=im[...,3]; ys,xs=np.where(a>30); q=pre(im[ys.min():ys.max()+1,xs.min():xs.max()+1]); h,w=q.shape[:2]; s=min(950/h,1000/w)
    q=cv2.resize(q,None,fx=s,fy=s,interpolation=cv2.INTER_AREA if s<1 else cv2.INTER_CUBIC); h,w=q.shape[:2]; o=np.zeros((1024,1024,4),np.float32); o[985-h:985,(1024-w)//2:(1024-w)//2+w]=q; b=un(o).clip(0,255).astype(np.uint8)
    Image.fromarray(b[...,[2,1,0,3]]).save(f'{O}boss/{int(i):02d}.webp',quality=84,method=5,exact=True); print(i,c,w,h)
