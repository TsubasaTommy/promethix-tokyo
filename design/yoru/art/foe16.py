import sys; sys.path.insert(0,'/tmp/kari'); from foe2 import *
t='very tall thin hooded wraith in a long ragged black robe down to the ground, extremely long sleeves with long thin blade fingers, tattered wide cloth, two small glowing eyes in the dark hood'
for sd in (12,13):
    o,s=C.run(cut(g(Q+FP+t,NEG+', front view, human face, modern, facing right, nude, bare skin',896,1024,sd))); C.fetch(o['s']['images'][0],f'/tmp/kari/g/foe2/16_{sd}.png'); print(sd,round(s),flush=True)
