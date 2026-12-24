import sys; sys.path.insert(0,'/tmp/kari'); import gen as G, comfy as C
for sd in (5,6):
    d=G.cut(G.g(G.Q+'no humans, single huge jagged boulder torn out of a stone paved street, broken cobblestones and masonry on one face, deep cracks, chipped edges, strong side light from upper left, deep black shadows, grey stone, monochrome, centered, plain flat grey background',G.NEG+', text, grass, crystal, multiple objects, smooth, round',1024,1024,sd))
    o,s=C.run(d,900); C.fetch(o['s']['images'][0],f'/tmp/kari/g/rock_{sd}.png'); print(sd,round(s),flush=True)
