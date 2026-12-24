"""tongue_font.py : 悪魔の字の書体を作り、public/karu/tongue.woff2 へ出す（リポジトリの直下で実行）
縦に続けて書く字。1文字ごとに縦の背骨があり、続けて並べると1本につながる。U+E000 が言葉の頭、E001 が終わり、E010〜 が中の字。"""
import math,random,sys
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
N=48; CX,CY=500,380; TOP,BOT=CY+548,CY-548
def bez(p,n=22):
    out=[]
    for i in range(n+1):
        t=i/n; q=list(p)
        while len(q)>1: q=[((1-t)*a[0]+t*b[0],(1-t)*a[1]+t*b[1]) for a,b in zip(q,q[1:])]
        out.append(q[0])
    return out
def area(P): return sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(P,P[1:]+P[:1]))/2
class G:
    def __init__(s): s.c=[]
    def poly(s,P,hole=False):
        if (area(P)>0)!=hole: P=P[::-1]
        s.c.append(P)
    def stroke(s,pts,w):
        """w(t): その位置の太さ。筆の角度で、横の線を少し細くする"""
        L,R=[],[]; n=len(pts)-1
        for i,(x,y) in enumerate(pts):
            a=pts[max(0,i-1)]; b=pts[min(n,i+1)]; dx,dy=b[0]-a[0],b[1]-a[1]; d=math.hypot(dx,dy) or 1; k=w(i/n)*(.72+.28*abs(dy/d))/2; L.append((x-dy/d*k,y+dx/d*k)); R.append((x+dy/d*k,y-dx/d*k))
        s.poly(L+R[::-1])
    def thorn(s,x,y,l,up,side,w=92): # 背骨から反って出る棘
        s.stroke(bez([(x,y),(x+side*l*.55,y-up*.12),(x+side*l*.95,y+up*.35),(x+side*l,y+up)]),lambda t:w*(1-t)**.8+3)
    def moon(s,x,y,r,a0,a1,w=94): # 三日月
        s.stroke([(x+r*math.cos(a0+(a1-a0)*i/26),y+r*math.sin(a0+(a1-a0)*i/26)) for i in range(27)],lambda t:w*math.sin(math.pi*min(1,max(0,t)))**.75+4)
    def ring(s,x,y,r,w=40):
        o=[(x+r*math.cos(i*math.pi/14),y+r*1.12*math.sin(i*math.pi/14)) for i in range(28)]; k=(r-w)/r; s.poly(o); s.poly([(x+w*.12+(a-x)*k,y+(b-y)*k*.94) for a,b in o],True)
    def drop(s,x,y,r): s.poly([(x-r*.62,y),(x-r*.1,y+r*.34),(x,y+r*1.15),(x+r*.16,y+r*.3),(x+r*.62,y),(x+r*.1,y-r*.34),(x,y-r*1.15),(x-r*.16,y-r*.3)])
    def slash(s,x,y,l,d,w=62): s.stroke(bez([(x-l,y-d),(x-l*.2,y+d*.7),(x+l*.3,y-d*.5),(x+l,y+d)]),lambda t:w*math.sin(math.pi*t)**.6+3)
def spine(g,r,a=TOP,b=BOT,w0=88,w1=88,sway=0): g.stroke(bez([(CX,a),(CX+sway,a-(a-b)*.33),(CX-sway,a-(a-b)*.66),(CX,b)],26),lambda t:(w0*(1-t)+w1*t)*(1+.32*math.sin(math.pi*t)))
def mid(i):
    r=random.Random(901+i*17); g=G(); spine(g,r,sway=r.choice([-46,-24,0,24,46])); A=['thorn2','moon','ring','fork','slash','drop','hook','comb']; a=A[i%8]; s=1 if (i//8)%2 else -1; b=A[(i*3+1+i//8)%8]
    def part(k,side,y):
        if k=='thorn2': g.thorn(CX,y+90,r.randint(230,330),r.randint(120,210),side); g.thorn(CX,y-90,r.randint(170,260),r.randint(70,150),side,60)
        if k=='moon': R=r.randint(150,200); g.moon(CX+side*(R+28),y,R,math.pi*(.5 if side>0 else .5)+.35,math.pi*(-.5)+(0 if side>0 else math.pi*2)-.35+(.0),84)
        if k=='ring': R=r.randint(92,122); g.ring(CX+side*(R+8),y,R)
        if k=='fork': L=r.randint(260,330); g.thorn(CX,y-40,L,190,side); g.thorn(CX+side*L*.42,y-52,L*.55,-150,side,48)
        if k=='slash': g.slash(CX+side*40,y,r.randint(230,300),r.choice([-70,70,110]))
        if k=='drop': g.thorn(CX,y,150,60,side,72); g.drop(CX+side*r.randint(255,300),y+r.randint(70,130),r.randint(62,80))
        if k=='hook': L=r.randint(220,300); g.stroke(bez([(CX,y+120),(CX+side*L*1.3,y+190),(CX+side*L*1.25,y-170),(CX+side*L*.35,y-120)]),lambda t:78*math.sin(math.pi*(.12+t*.88))**.7+4)
        if k=='comb': [g.thorn(CX,y+130-j*120,r.randint(150,300),70,side,64) for j in range(3)]
    part(a,s,CY+r.randint(80,190)); part(b,-s,CY-r.randint(90,210))
    if i%5==2: g.drop(CX+s*r.randint(220,300),CY-r.randint(230,300),58)
    return g
def head(): # 角。言葉のはじまり
    g=G(); spine(g,None,CY+190,BOT,36,88)
    for s in(-1,1): g.stroke(bez([(CX,CY-60),(CX+s*330,CY-40),(CX+s*400,CY+330),(CX+s*150,CY+500)],30),lambda t:124*(1-t)**.75+3)
    g.drop(CX,CY+330,82); return g
def tail(): # 尾。言葉の終わり
    g=G(); g.stroke(bez([(CX,TOP),(CX+30,CY+150),(CX-250,CY-260),(CX+150,CY-400),(CX+300,CY-60)],34),lambda t:104*(1-t)**.62+4); g.thorn(CX-6,CY+190,250,150,1,64); g.drop(CX-210,CY+170,60); return g
gl={'.notdef':G(),'head':head(),'tail':tail()}; cmap={0xE000:'head',0xE001:'tail'}
for i in range(N): gl[f'm{i:02d}']=mid(i); cmap[0xE010+i]=f'm{i:02d}'
def pen(g):
    p=TTGlyphPen(None)
    for c in g.c:
        q=[(round(x),round(y)) for x,y in c]; q=[a for a,b in zip(q,q[-1:]+q[:-1]) if a!=b]; p.moveTo(q[0]); [p.lineTo(v) for v in q[1:]]; p.closePath()
    return p.glyph()
fb=FontBuilder(1000,isTTF=True); order=list(gl); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); G2={k:pen(v) for k,v in gl.items()}; fb.setupGlyf(G2); fb.setupHorizontalMetrics({k:(1000,getattr(G2[k],'xMin',0) or 0) for k in order}); fb.setupHorizontalHeader(ascent=880,descent=-120)
fb.setupNameTable({'familyName':'Karu Tongue','styleName':'Regular'}); fb.setupOS2(sTypoAscender=880,sTypoDescender=-120,usWinAscent=930,usWinDescent=170); fb.setupPost(); fb.font.flavor='woff2'; fb.save('public/karu/tongue.woff2')
if len(sys.argv)>1: fb.font.flavor=None; fb.save(sys.argv[1])
