# 異形の部品を余白なしに切り出し（長い辺 640）、冒頭の話の絵を縮めて、public/karu/ へ出す。引数: 名前=種（省くと5）
import sys,os,numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageChops
CUT={'wolftail':('5',[(300,175),(345,200),(350,340),(255,340),(262,250),(275,200)],-90),'bonearm':('5',[(0,140),(130,150),(172,100),(200,108),(196,132),(150,185),(60,225),(0,225)],0),'shadowarm':('5',[(0,140),(100,165),(186,132),(200,140),(200,158),(110,195),(60,225),(0,225)],0),'spikes':('5',[(0,0),(380,0),(380,228),(0,228)],0)}
G='/tmp/kari/g/'; O='public/karu/'; pick=dict(a.split('=') for a in sys.argv[1:])
os.makedirs(O+'part',exist_ok=True); os.makedirs(O+'mov',exist_ok=True)
for n in 'demonwing whitewing blackwing dragontail wolftail bonearm spikes starwing shadowarm bladewing'.split():
    p=f'{G}part/{n}_{pick.get(n,"5")}.png'
    if not os.path.exists(p): continue
    im=Image.open(p)
    if n in CUT and pick.get(n,'5')==CUT[n][0]:  # 余計な体を外し、使う所だけ残す。[種, 囲み（380 を1辺とした座標）, 回す角度]
        m=Image.new('L',im.size,0); k=im.width/380; ImageDraw.Draw(m).polygon([(x*k,y*k) for x,y in CUT[n][1]],fill=255); m=m.filter(ImageFilter.GaussianBlur(2)); im.putalpha(ImageChops.multiply(im.getchannel('A'),m)); im=im.rotate(CUT[n][2],expand=True)
    a=np.array(im)[...,3]; ys,xs=np.where(a>60); im=im.crop((xs.min(),ys.min(),xs.max()+1,ys.max()+1))
    if n in pick.get('flip','dragontail').split(','): im=im.transpose(Image.FLIP_LEFT_RIGHT)
    k=640/max(im.size); im=im.resize((round(im.width*k),round(im.height*k)),Image.LANCZOS)
    b=np.array(im).astype(float); b[...,:3]=np.clip(255*(b[...,:3]/255)**.8*1.08,0,255); Image.fromarray(b.astype('uint8')).save(f'{O}part/{n}.webp',quality=86,method=5)
for i in range(7):
    p=f'{G}mov/{i}_{pick.get("m"+str(i),"5")}.png'
    if os.path.exists(p): Image.open(p).convert('RGB').resize((1600,914),Image.LANCZOS).save(f'{O}mov/{i}.webp',quality=82,method=5)
