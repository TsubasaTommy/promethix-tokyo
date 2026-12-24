"""redo.py  下敷きの絵から、同じ立ち方で描き直す。武器の絵もここで"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C, gen as G
def i2i(base,pos,neg,seed,den,to,cutit=True):
    n=C.upload(base); d=G.g(pos,neg,896,1152,seed); d['l']={'class_type':'VAEEncode','inputs':{'pixels':['im',0],'vae':['a',0]}}; d['im']={'class_type':'LoadImage','inputs':{'image':n}}; d['k']['inputs']['denoise']=den
    o,s=C.run(G.cut(d),500); C.fetch(o['s']['images'][0],to); print(to,round(s),flush=True)
P=G.HP
F=G.FACE
R={3:(F+'black knight, extremely thick heavy black iron armor, bulky, glowing orange embers leaking from the seams between plates, massive layered pauldrons, burnt black cape',.8),
 4:(F+'beast knight, wolf head shaped steel helmet with ears and fangs, dark fur mantle over the shoulders, jagged black armor with spikes, huge clawed gauntlets, ragged fur cape',.82),
 7:(F+'demon king, tall crown of long black horns on the helmet, black and dark crimson royal armor, engraved gold edges, spiked pauldrons, enormous black and red royal cape',.82),
 8:(F+'fallen angel knight, ivory white and tarnished gold armor, glowing golden broken halo ring behind the helmet, cape made of long black and white feathers',.82),
 9:(F+'star eater knight, midnight blue black armor, crescent moon shaped helmet crest, starry night sky galaxy glowing inside the gaps between plates, cape made of dark night sky full of small stars',.82),
 10:('completely pitch black silhouette of a knight, featureless black body, thin white rim light outline, closed helm, long dark red scarf, small white lantern light at the belt, black cape dissolving into smoke',.8)}
if __name__=='__main__':
    for i,(t,den) in R.items():
        to=f'/tmp/kari/g/hero/{i:02d}_b.png'
        if not os.path.exists(to): i2i('/tmp/kari/g/hero/00_11.png',G.Q+P+t,G.NEG+', weapon, sword, front view, skirt, high heels, woman, 1girl',21+i,den,to)
    W=['a single chipped broken-edged medieval longsword, worn steel, simple crossguard','a single huge gothic greatsword, wide fuller, brass crossguard','a single greatsword carved from dragon bone, jagged ivory edge, glowing amber cracks','a single enormous slab-like black iron sword, thick rectangular blade, glowing orange cracks','a single brutal greatsword with serrated dark steel blade, fur wrapped grip, red tint','a single ghostly giant war scythe, long black pole, pale teal glowing curved blade','a single cursed demon greatsword, dark violet living blade, glowing purple veins','a single royal demon sword, black blade with crimson glowing runes, gold crossguard','a single holy sword with ivory and gold blade, broken halo ring as crossguard, faint golden glow','a single sword with a blade of night sky and stars, dark blue crystal, glowing white core']
    for i,t in enumerate(W):
        to=f'/tmp/kari/g/weapon_{i:02d}.png'
        if os.path.exists(to): continue
        d=G.g(G.Q+'no humans, still life, weapon focus, '+t+', perfectly horizontal, hilt on the left, blade pointing right, entire weapon visible, side view, centered, plain flat grey background',G.NEG+', person, hands, multiple weapons, two swords, diagonal, vertical, sheath',1408,512,5)
        o,s=C.run(G.cut(d),500); C.fetch(o['s']['images'][0],to); print(to,round(s),flush=True)
