# 技に出る絵（狼の頭・竜の頭・岩）を、灰色の1枚にまとめて public/karu/fx.webp に出す。1マス 512
import cv2,numpy as np,sys
from PIL import Image
G='/tmp/kari/g/'; OUT='public/karu/fx.webp'; wolf,dragon=(sys.argv[1:]+['5','5'])[:2]
def cell(p,poly=None,flip=False):
    im=cv2.imread(p,-1).astype(np.float32); a=im[...,3]
    if poly is not None: m=np.zeros(a.shape,np.uint8); cv2.fillPoly(m,[(np.array(poly)*im.shape[0]/600).astype(np.int32)],255); a=np.minimum(a,cv2.GaussianBlur(m,(0,0),1.2))
    l=cv2.cvtColor(im[...,:3].astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32); lo,hi=np.percentile(l[a>200],[3,98.5]); l=np.clip((l-lo)/(hi-lo),0,1)**.8*255
    ys,xs=np.where(a>40); l,a=l[ys.min():ys.max()+1,xs.min():xs.max()+1],a[ys.min():ys.max()+1,xs.min():xs.max()+1]
    if flip: l,a=l[:,::-1],a[:,::-1]
    h,w=l.shape; s=476/max(h,w); q=cv2.resize(np.dstack([l*a/255,a]),(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA); o=np.zeros((512,512,2),np.float32); y,x=(512-q.shape[0])//2,(512-q.shape[1])//2; o[y:y+q.shape[0],x:x+q.shape[1]]=q
    v=np.where(o[...,1]>0,o[...,0]/np.maximum(o[...,1],1)*255,0); return np.dstack([v,v,v,o[...,1]]).clip(0,255).astype(np.uint8)
ROCK=[(40,372),(40,250),(90,130),(180,80),(270,40),(330,45),(400,130),(440,180),(500,240),(480,275),(432,345),(405,378),(392,425),(330,452),(230,455),(130,436),(95,412)]
Image.fromarray(np.hstack([cell(G+f'wolf_{wolf}.png'),cell(G+f'dragon_{dragon}.png'),cell(G+'rock_6.png',ROCK)])).save(OUT,quality=88,method=5,exact=True)
