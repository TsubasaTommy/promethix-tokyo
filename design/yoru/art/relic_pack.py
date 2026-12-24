"""relic_pack.py [番号:種 ...] 主人公が身に下げる品の絵を、灰色の1枚（4×4、1マス256）にまとめて public/karu/relic.webp に出す。既定の種は 11"""
import cv2,numpy as np,sys,os
from PIL import Image
G='/tmp/kari/g/relic/'; pick=dict((int(a),int(b)) for a,b in (x.split(':') for x in sys.argv[1:])); W=256; sheet=np.zeros((W*4,W*4,4),np.uint8)
for i in range(12):
    p=f'{G}{i:02d}_{pick.get(i,11)}.png'
    if not os.path.exists(p): print('無い',i); continue
    im=cv2.imread(p,-1).astype(np.float32); a=im[...,3]
    n,lab,st,_=cv2.connectedComponentsWithStats((a>60).astype(np.uint8)); keep=np.zeros(a.shape,np.uint8)
    for k in range(1,n):
        if st[k,4]>st[1:,4].max()*.03: keep|=(lab==k).astype(np.uint8)
    a=a*cv2.dilate(keep,np.ones((5,5),np.uint8)); l=cv2.cvtColor(im[...,:3].astype(np.uint8),cv2.COLOR_BGR2GRAY).astype(np.float32)
    lo,hi=np.percentile(l[a>200],[2,99]); l=np.clip((l-lo)/(hi-lo),0,1)**.85*255; ys,xs=np.where(a>40); l,a=l[ys.min():ys.max()+1,xs.min():xs.max()+1],a[ys.min():ys.max()+1,xs.min():xs.max()+1]
    h,w=l.shape; s=min((W-10)/h,(W-10)/w); q=cv2.resize(np.dstack([l*a/255,a]),(round(w*s),round(h*s)),interpolation=cv2.INTER_AREA); o=np.zeros((W,W,2),np.float32); y=(W-q.shape[0])//2 if i in(1,8,10) else 5; x=(W-q.shape[1])//2; o[y:y+q.shape[0],x:x+q.shape[1]]=q
    v=np.where(o[...,1]>0,o[...,0]/np.maximum(o[...,1],1)*255,0); r,c=divmod(i,4); sheet[r*W:r*W+W,c*W:c*W+W]=np.dstack([v,v,v,o[...,1]]).clip(0,255).astype(np.uint8)

# 絵では形が合わないものは、ここで描く。2 鐘の舌 / 4 時計は針だけ / 6 紙片 / 9 名札 / 10 帽子だけ残す / 11 袖
from PIL import ImageDraw,ImageFilter
N=4; rng=np.random.default_rng(3)
def cell(i,f,noise=26):
    m=Image.new('L',(W*N,W*N),0); v=Image.new('L',(W*N,W*N),0); f(ImageDraw.Draw(m),ImageDraw.Draw(v),lambda *p:[(x*N,y*N) for x,y in p])
    v,m=(np.asarray(q.filter(ImageFilter.GaussianBlur(2)).resize((W,W),Image.LANCZOS)).astype(np.float32) for q in (v,m)); g=cv2.GaussianBlur(rng.normal(0,1,(W,W)).astype(np.float32),(0,0),1.6); v=v+g/g.std()*noise*.5; r,c=divmod(i,4); sheet[r*W:r*W+W,c*W:c*W+W]=np.dstack([v,v,v,m]).clip(0,255).astype(np.uint8)
def tongue(m,v,p):
    for d,q in ((m,255),(v,90)): d.ellipse(p((112,4),(144,36)),outline=q,width=8*N); d.polygon(p((120,30),(136,30),(140,176),(116,176)),fill=q); d.ellipse(p((88,164),(168,246)),fill=q)
    v.polygon(p((121,32),(126,32),(125,176),(118,176)),fill=205); v.ellipse(p((98,174),(134,212)),fill=190); v.line(p((150,186),(132,210),(146,238)),fill=20,width=3*N)
def strip(m,v,p):
    L=[(104+6*np.sin(y*.05)+rng.uniform(-2,2),y) for y in range(4,250,7)]; R=[(154+6*np.sin(y*.05)+rng.uniform(-2,2),y) for y in range(4,250,7)]
    for d,q in ((m,255),(v,214)): d.polygon(p(*L,*R[::-1]),fill=q)
    for y in range(16,200,15): x=129+6*np.sin(y*.05); v.line(p((x-8,y),(x+9,y+3)),fill=18,width=4*N); v.line(p((x+1,y-5),(x-3,y+11)),fill=18,width=4*N)
    v.line(p((128,196),(130,250)),fill=14,width=5*N)
def plate(m,v,p):
    for d,q in ((m,255),(v,176)): d.rounded_rectangle(p((78,18),(178,240)),6*N,fill=q)
    for x in range(86,176,11): v.line(p((x,20),(x+rng.uniform(-4,4),238)),fill=int(rng.uniform(120,160)),width=2*N)
    v.rectangle(p((78,18),(178,240)),outline=70,width=5*N); v.ellipse(p((119,28),(137,46)),fill=12)
def sleeve(m,v,p):
    q=p((92,6),(166,6),(182,120),(196,232),(66,240),(80,120))
    m.polygon(q,fill=255); v.polygon(q,fill=150)
    for a,b,k in ((104,92,96),(126,122,196),(146,158,104),(158,178,190)): v.line(p((a,8),((a+b)/2+4,120),(b,236)),fill=k,width=7*N)
    v.polygon(p((66,222),(195,214),(197,232),(66,240)),fill=206)
for i,f in ((2,tongue),(6,strip),(9,plate),(11,sleeve)): cell(i,f)
a=sheet[W:2*W,:W]; a[200:]=0; a[:,172:]=0; cv2.circle(a,(93,127),46,(232,232,232,255),-1,cv2.LINE_AA)
for h in range(12): t=h*np.pi/6; cv2.line(a,tuple(int(z) for z in (93+np.sin(t)*36,127-np.cos(t)*36)),tuple(int(z) for z in (93+np.sin(t)*43,127-np.cos(t)*43)),(40,40,40,255),3,cv2.LINE_AA)
for t,l,w in (((4+47/60)*np.pi/6,24,7),(47*np.pi/30,38,4)): cv2.line(a,(93,127),(int(93+np.sin(t)*l),int(127-np.cos(t)*l)),(8,8,8,255),w,cv2.LINE_AA)
b=a[:200,:172].copy(); a[:]=0; a[5:245,25:231]=cv2.resize(b,(206,240),interpolation=cv2.INTER_AREA)
h=sheet[2*W:3*W,2*W:3*W]; keep=np.zeros((W,W),np.uint8); cv2.fillPoly(keep,[np.array([[0,0],[255,0],[255,75],[222,96],[170,92],[120,84],[70,82],[20,100],[0,100]],np.int32)],255); h[...,3]=np.minimum(h[...,3],keep); h[:]=np.roll(h,78,0)
Image.fromarray(sheet).save('public/karu/relic.webp',quality=86,method=5)
v=sheet.astype(float); a=v[...,3:]/255; cv2.imwrite('/tmp/kari/relic.jpg',(v[...,:3]*a+90*(1-a)).astype(np.uint8))
