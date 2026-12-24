"""kin.py [種,..] [番号,..] 主人公の体に棲みつくもの16枚。public/karu/kin.webp（1マス256・4×4）へまとめるのは kin_pack.py"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C
src=open('/tmp/kari/gen.py').read(); exec(src[src.index("Q='"):src.index("SET={")])
A='no humans, single animal, full body, side view, plain flat grey background, cold moonlight rim light, victorian gothic horror, realistic, '
O='no humans, no animals, object only, single object, miniature diorama, front view, plain flat grey background, cold moonlight rim light, victorian gothic horror, '
F=[
 (A,'black raven perched standing, wings folded, facing left, long beak'),
 (A,'black raven flying, facing left, both wings raised high up, spread feathers'),
 (A,'black raven flying, facing left, both wings lowered down, spread feathers'),
 (O,'large round bird nest made of twigs, three pale eggs inside, side view'),
 (A.replace('side view','front view'),'white barn owl perched standing, wings folded, heart shaped face'),
 (A.replace('side view','top view'),'large pale moth, both wings fully spread open, symmetrical, furry body'),
 (A,'black bat hanging upside down, wings wrapped around the body'),
 (A,'black cat curled up sleeping, tail around the body, lying down'),
 (O,'single small crooked old stone cottage, steep roof, chimney, one door, two windows'),
 (O,'three narrow tall crooked old gothic town houses side by side, steep roofs, many small windows'),
 (O,'small old gothic stone chapel with a tall pointed steeple, rose window'),
 (O,'tall narrow old gothic clock tower, clock face, pointed roof'),
 (O,'single small bare crooked leafless tree, twisted branches, roots'),
 ('no humans, no animals, no building, nature only, front view, plain flat grey background, cold moonlight, realistic, ','low flat wide clump of green moss and short grass, dotted with many tiny white wildflowers'),
 (A,'small young stag deer standing, thin antlers, facing left'),
 (O,'short round old stone tower with conical wooden cap roof, one small window, one door, tower mill without sails'),
]
sds=[int(x) for x in (sys.argv[1] if len(sys.argv)>1 else '11').split(',')]; only=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 else range(16)
for sd in sds:
    for i in only:
        out=f'/tmp/kari/g/kin/{i:02d}_{sd}.png'
        if os.path.exists(out): continue
        o,s=C.run(cut(g(Q+F[i][0]+F[i][1],NEG+', modern, frame, border, person, man, woman, human'+('' if F[i][0][:14]!=O[:14] else ', monster, bird, wolf, skull'),896,896,sd))); C.fetch(o['s']['images'][0],out); print(i,sd,round(s),flush=True)
