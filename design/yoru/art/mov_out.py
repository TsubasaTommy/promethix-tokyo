"""mov_out.py 番号=元絵[:彩度[:明るさ]] ... : 冒頭の話の絵を、色をそろえて public/karu/mov/ へ出す"""
import sys,numpy as np
from PIL import Image
for a in sys.argv[1:]:
    i,r=a.split('='); p,*o=r.split(':'); s=float(o[0]) if o else .5; v=float(o[1]) if len(o)>1 else .85
    b=np.array(Image.open(p).convert('RGB').resize((1600,914),Image.LANCZOS)).astype(np.float32)/255; l=(b@np.array([.3,.59,.11],np.float32))[...,None]
    warm=np.clip((b[...,:1]-b[...,2:])*4,0,1); k=s+(1-s)*warm  # 灯の暖かい色は残し、青だけ抑える
    c=(l+(b-l)*k)*(v+(1-v)*np.clip(l*1.6,0,1)); Image.fromarray((c.clip(0,1)*255).astype(np.uint8)).save(f'public/karu/mov/{i}.webp',quality=82,method=5)
