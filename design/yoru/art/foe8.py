import sys; sys.path.insert(0,'/tmp/kari'); from foe2 import *
t='colossal stone giant wrapped in heavy ragged moss covered cloak and thick ropes, long cloth down to the knees, tiny hooded head, massive cracked stone arms touching the ground, stooping'
for sd in (12,13):
    o,s=C.run(cut(g(Q+FP+t,NEG+', front view, human face, modern, facing right, nude, bare skin, muscular',896,1024,sd))); C.fetch(o['s']['images'][0],f'/tmp/kari/g/foe2/08_{sd}.png'); print(sd,round(s),flush=True)
