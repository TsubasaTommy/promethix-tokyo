"""404 の小舟に立つ影（public/stage/rider.webp）を焼く。主人公の立ち姿の絵 → 黒い影と、穴の側（右上）だけの細い縁の光。
使い方: python3 rider.py 立ち姿.png 出力.webp（立ち姿は、/karu の題の画面で描かれている 1280×1280 の絵を PNG にしたもの）"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G
im=Image.open(sys.argv[1]).convert('RGBA'); a=np.asarray(im).astype(float)/255; al=a[...,3]
ys,xs=np.where(al>.1); y0,y1,x0,x1=ys.min()-4,ys.max()+5,xs.min()-4,xs.max()+5
a=a[y0:y1,x0:x1]; al=a[...,3]; lum=a[...,:3]@np.array([.3,.55,.15])
b=G(al,1.6); gy,gx=np.gradient(b); d=np.clip(-(gx*.86-gy*.5),0,1); rim=np.clip(d/ .16,0,1)*al
fold=np.clip(lum-G(lum,5),0,1)*1.6*al                    # 鎧の稜線を、ごく薄く残す
warm=(a[...,0]>.5)&(a[...,0]>a[...,2]*1.8)                 # 腰の灯のまわりは残さない
fold=np.where(G(warm.astype(float),4)>.05,0,fold)
red=((a[...,0]>.35)&(a[...,1]<.14)&(a[...,2]<.18)).astype(float)
c=np.array([.055,.05,.06])[None,None]*np.ones(a.shape[:2]+(1,))
c=c+red[...,None]*np.array([.42,.03,.03])+fold[...,None]*np.array([.5,.55,.6])+rim[...,None]*np.array([.78,.84,.9])
o=np.dstack([np.clip(c,0,1),al]); r=Image.fromarray((o*255).astype('uint8'),'RGBA')
r.save(sys.argv[2],quality=82,method=6,alpha_quality=90)
