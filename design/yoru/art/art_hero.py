# 主人公: 元絵を部位に切り、姿ごとに1枚のシートと関節の表（hero.json）にする
import cv2,numpy as np,json,os,sys,rig
from PIL import Image
OUT='public/karu/'; os.makedirs(OUT+'hero',exist_ok=True); SC=.62; H,W=1152,896
def m(poly,soft=2.0,grow=0):
    a=np.zeros((H,W),np.uint8); cv2.fillPoly(a,[np.array(poly)],255)
    if grow: a=cv2.dilate(a,np.ones((grow,grow),np.uint8))
    return cv2.GaussianBlur(a,(0,0),soft).astype(np.float32)/255 if soft else a.astype(np.float32)/255
def src(i):
    for s in 'cb': 
        p=f'/tmp/kari/g/hero/{i:02d}_{s}.png'
        if os.path.exists(p): return p
    return f'/tmp/kari/g/hero/{i:02d}_11.png'
table=[]
for i in range(11):
    im=cv2.imread(src(i),cv2.IMREAD_UNCHANGED).astype(np.float32); t=rig.T.get(i,{}); P={**rig.D,**t.get('p',{})}; J={**rig.J,**t.get('j',{})}
    rgb,al=im[...,:3],im[...,3]/255
    if i==10: red=np.clip((rgb[...,2]-rgb[...,1]*1.5)/20,0,1); lum=np.clip((rgb.max(2)-150)/60,0,1); rgb=rgb*(.22+.78*np.maximum(red,lum*(np.hypot(*(np.mgrid[0:H,0:W]-np.array([560,588])[:,None,None]))<75)))[...,None]
    al=np.where(al<.06,0,al)
    if i in rig.SHADOW: al[1040:]*=(np.maximum(m(P['shinF'],3,9),m(P['shinR'],3,9)))[1040:]
    al=al*np.clip((np.arange(W)-2)/70,0,1)[None,:]**.8
    limbs=np.maximum.reduce([m(P[k],0,5) for k in('arm1','arm2')]); legs=np.maximum.reduce([m(P[k],0) for k in('thighF','shinF','thighR','shinR')])
    # 腕をどけたあとの、外套と胴を埋める
    small=.5; mk=cv2.resize(((limbs>0)&(al>.02)).astype(np.uint8)*255,None,fx=small,fy=small,interpolation=cv2.INTER_NEAREST); base=cv2.resize(rgb,None,fx=small,fy=small).astype(np.uint8)
    out=cv2.resize((al<.5).astype(np.uint8),None,fx=small,fy=small,interpolation=cv2.INTER_NEAREST)
    fill=cv2.resize(cv2.inpaint(base,np.maximum(mk,out*255),6,cv2.INPAINT_TELEA),(W,H)).astype(np.float32); k=cv2.GaussianBlur((limbs>0).astype(np.float32),(0,0),3)[...,None]; plain=rgb*(1-k)+fill*k
    tor=m(P['torso']); head=m(P['head']); far=m(P['far'],1.5,5)*(1-tor)
    # 腕の外側だった所は、外套が続いているとみなして塗る（胴より左、裾の線より上）
    hull=np.zeros((H,W),np.uint8); cv2.fillPoly(hull,[np.array(P.get('capefill',[(560,235),(440,320),(330,520),(400,600),(480,560),(520,330)]))],255); hull=cv2.GaussianBlur(hull,(0,0),3).astype(np.float32)/255
    layers={
     'cape':(plain,np.maximum(al*(1-(limbs>0)*0),hull*(limbs>0))*(1-np.clip(m(P['head'],2),0,1))*(1-m([(705,255),(896,255),(896,1152),(560,1152),(560,700),(640,640)],2))*(1-m(P.get('legs',[(370,770),(480,640),(560,640),(560,1152),(200,1152),(210,930)]),3))),
     'torso':(plain,np.maximum(al,hull*0)*tor), 'head':(rgb,al*head),
     'arm1':(rgb,al*m(P['arm1'])),'arm2':(rgb,al*m(P['arm2'])),'thighF':(rgb,al*m(P['thighF'])),'shinF':(rgb,al*m(P['shinF'])),'thighR':(rgb,al*m(P['thighR'])),'shinR':(rgb,al*m(P['shinR']))}
    crops=[]
    for n,(c,a) in layers.items():
        ys,xs=np.where(a>.03); y0,y1,x0,x1=ys.min(),ys.max()+1,xs.min(),xs.max()+1; q=np.dstack([c*a[...,None],a*255])[y0:y1,x0:x1]; q=cv2.resize(q,None,fx=SC,fy=SC,interpolation=cv2.INTER_AREA); crops.append((n,q,x0,y0))
    crops.sort(key=lambda c:-c[1].shape[0]); SW=1024; x=y=r=2; row=0; sheet=np.zeros((1400,SW,4),np.float32); parts={}
    x=2;y=2
    for n,q,x0,y0 in crops:
        h,w=q.shape[:2]
        if x+w+2>SW: x=2; y+=row+3; row=0
        sheet[y:y+h,x:x+w]=q; a,b=J['torso' if n=='cape' else n]; parts[n]=[x,y,w,h]+[round((v-o)*SC,1) for v,o in((a[0],x0),(a[1],y0),(b[0],x0),(b[1],y0))]; row=max(row,h); x+=w+3
    T=parts['torso']; ox,oy=J['torso'][0]; lx,ly=J['lamp'][0]; parts['lamp']=[round((lx-ox)*SC,1),round((ly-oy)*SC,1)]
    sheet=sheet[:y+row+2]; a=sheet[...,3:]; o=np.where(a>0,sheet[...,:3]/np.maximum(a,1)*255,0); Image.fromarray(np.dstack([o[...,2],o[...,1],o[...,0],a[...,0]]).clip(0,255).astype(np.uint8)).save(f'{OUT}hero/{i:02d}.webp',quality=90,method=6); table.append(parts)
    if i in (0,2,7): cv2.imwrite(f'/tmp/kari/s{i}.png',(o*(a/255)+np.array([120,60,120])*(1-a/255)).clip(0,255).astype(np.uint8))
json.dump(table,open('src/lib/karu/hero.json','w'),separators=(',',':'))
