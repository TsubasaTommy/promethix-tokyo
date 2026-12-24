"""relic.py [種,..] [番号,..] 主人公が身に下げる品12個。public/karu/relic.webp（1マス256・4×4）へまとめるのは relic_pack.py"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C
src=open('/tmp/kari/gen.py').read(); exec(src[src.index("Q='"):src.index("SET={")])
O='no humans, no animals, object only, still life, single object, front view, whole object visible, plain flat grey background, cold moonlight rim light, victorian gothic horror, '
F=['single old worn leather boot, laces, side view','broken old straw broom, snapped short wooden handle, vertical','iron bell clapper, long iron rod with round ball end, broken, vertical','single worn dark leather glove hanging, wet, dripping water, fingers down','old round silver pocket watch on a short chain, white clock face, roman numerals, cracked glass','small old paper calling card with black border, tied with a black ribbon, blank','narrow long strip of old parchment paper, single line of wet black ink running down, vertical','old iron hand lantern with ring handle, glass panes, dim glowing flame inside','broken rusty long sword, blade snapped in half, chipped edge, simple cross guard, vertical, point up','small blank wooden name tag, rectangular plate, hole with cord','old black wide brimmed felt hat, side view','half sewn cloth sleeve with needle and thread hanging, visible stitches']
sds=[int(x) for x in (sys.argv[1] if len(sys.argv)>1 else '11').split(',')]; only=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else range(12)
for sd in sds:
    for i in only:
        out=f'/tmp/kari/g/relic/{i:02d}_{sd}.png'
        if os.path.exists(out): continue
        o,s=C.run(cut(g(Q+O+F[i],NEG+', modern, frame, border, person, man, woman, human, hand, monster, bird, wolf, skull, text, letters',896,896,sd))); C.fetch(o['s']['images'][0],out); print(i,sd,round(s),flush=True)
