# art_foe.py [組 0〜3] 群れの絵: 1枚の立ち絵を、歩き8コマ＋宙に浮く1コマに変形して並べる。r 明るさ / g 縁 / b 光る所
import cv2,numpy as np,sys
W,H=256,340
# 並びはどの組も同じ（歩く者・四つ足・大男・灯持ち・長物・鳥）。[元絵, 腰の高さ, 大きさ, 足どり（省くと、2番目だけ四つ足。q 四つ足 / b 二本足 / w 足の無いもの）]
SETS=[
 [('dfoe/00_0',.62,.86),('dfoe/01_0',.60,.62),('dfoe/02_0',.66,1.0),('dfoe/03_0',.62,.94,'q'),('dfoe/04_0',.62,.94),('dfoe/05_0',.62,.84)],
 [('dfoe/06_0',.66,.90),('foe2/07_11',.60,.70),('dfoe/08_0',.68,1.0),('dfoe/09_0',.70,.92),('dfoe/10_0',.68,.98),('dfoe/11_0',.70,.84)],
 [('dfoe/12_0',.62,.84),('foe2/07_11',.62,.74),('dfoe/14_1',.70,1.0),('dfoe/15_0',.66,.90),('dfoe/16_1',.66,.96),('dfoe/17_0',.72,.90)],
 [('dfoe/18_1',.62,.90),('foe2/13_11',.60,.74),('dfoe/20_0',.70,1.0),('dfoe/21_0',.70,.96),('dfoe/22_1',.66,1.0),('foe2/17_11',.62,.86)],
]
SETS[1][1]=('foe2/01_11',.60,.70)
SET=int(sys.argv[1]) if len(sys.argv)>1 else 0; SRC=SETS[SET]
HOT={(0,1):(0,.5),(0,2):(0,.3),(0,3):(0,.6),(1,0):(0,0),(1,1):(0,0),(1,2):(0,.4),(1,4):(0,.4),(2,1):(0,0),(2,2):(0,.3),(2,4):(0,.3),(2,5):(0,.4),(3,1):(0,.35),(3,2):(0,0),(3,5):(0,0)} # 光る所を残す高さの範囲
atlas=np.zeros((H*6,W*9,4),np.uint8)
def fit(im,hk):
    a=im[...,3]; ys,xs=np.where(a>40); im=im[ys.min():ys.max()+1,xs.min():xs.max()+1]; h,w=im.shape[:2]
    s=min((H-14)*hk/h,(W-34)/w); im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); h,w=im.shape[:2]
    o=np.zeros((H,W,4),np.float32); f=im.astype(np.float32); f[...,:3]*=f[...,3:]/255; o[H-6-h:H-6,(W-w)//2:(W-w)//2+w]=f; return o,H-6-h,h
for k,(n,hip,hk,*way) in enumerate(SRC):
    way=way[0] if way else 'q' if k==1 else 'b'; im=cv2.imread(f'/tmp/kari/g/{n}.png',cv2.IMREAD_UNCHANGED)
    if im is None: print('無い',n); continue
    src,top,h=fit(im,hk); hy=top+h*hip; foot=H-6; Y,X=np.mgrid[0:H,0:W].astype(np.float32)
    row=src[int(top+h*.9):foot,:,3].sum(0); cx=float((row*np.arange(W)).sum()/max(1,row.sum()))
    for f in range(9):
        a=f/8*2*np.pi; c=abs(np.cos(a)); v=np.clip((Y-hy)/(foot-hy),0,1); air=f==8
        kx=1.12 if air else .30+.70*c; g=1+(kx-1)*v**.8; bob=0 if air else (1-c)*5
        if way=='w': # 足の無いもの: 体が波打って進む
            sx=X+np.sin(a+Y/34)*7*np.clip((Y-top)/h+.25,0,1); sy=Y+np.sin(a+X/26)*3
        elif way=='q': # 四つ足: 前と後ろの脚を別々に振る
            kx=1-(1-kx)*.5; d=np.where(X<W*.5,W*.27,W*.72); q=X-d; sx=X+q*(1/(1+(kx-1)*v**.8)-1)*np.clip((W*.20-abs(q))/(W*.09),0,1); sy=Y+bob*(1-v)+np.sin(a+X/W*3)*3*(1-v); side=(X-W/2)/W*12*np.sin(a)*(1-v); sy=sy+side
        else:
            q=X-cx; lim=W*.25*g; sx=X+np.clip(q,-lim,lim)*(1/g-1); sy=Y-0*v+(-bob if not air else 0)*(1-v)*-1; up=1-v; sx=sx+np.sin(a*2)*3.0*up*(1-(Y-top)/h)
            sy=sy-0; sw=np.sin(a+Y/26)*3*np.exp(-((Y-hy)/50)**2); sx=sx+sw
            if air: sx=sx+(Y-hy)*.10*(1-v); 
            lift=np.where(X>cx,1,0)*v*(1-c)*9; sy=sy+(0 if air else lift)
        fr=cv2.remap(src,sx.astype(np.float32),sy.astype(np.float32),cv2.INTER_LINEAR,borderValue=0)
        al=fr[...,3]; rgb=np.where(al[...,None]>1,fr[...,:3]/np.maximum(al[...,None],1)*255,0); l=rgb@np.array([.114,.587,.299])/255
        soft=cv2.GaussianBlur(np.roll(al,(3,2),(0,1)),(0,0),3)/255; edge=np.where(al>100,np.clip((.86-soft)*2.4,0,1),0)
        lo=np.clip(l*2.1+.05,0,1); hot=np.clip((l-.70)/.18,0,1); 
        z=HOT.get((SET,k),(0,1)); hot*=(Y>=top+h*z[0])&(Y<top+h*z[1])
        y0,x0=k*H,f*W; atlas[y0:y0+H,x0:x0+W]=np.dstack([hot*255,edge*255,lo*255,al]).astype(np.uint8)
atlas[atlas[...,3]==0]=0
out='public/karu/'; import os; os.makedirs(out,exist_ok=True)
cv2.imwrite(f'/tmp/kari/foes{SET}.png',atlas)
from PIL import Image; g=np.maximum(atlas[...,2]*.8,np.where(atlas[...,0]>60,205+atlas[...,0]*.196,0)).clip(0,255).astype(np.uint8); Image.fromarray(np.dstack([g,g,g,atlas[...,3]])).save(out+(f'foes{SET}.webp' if SET else 'foes.webp'),quality=88,method=6)
v=atlas.astype(float); a=v[...,3:]/255; m=np.repeat(v[...,2:3],3,2)*a+90*(1-a)+v[...,0:1]*np.array([0,.5,1])*a; cv2.imwrite(f'/tmp/kari/foes{SET}.jpg',m.clip(0,255))
