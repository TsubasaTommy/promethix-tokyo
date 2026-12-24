"""evo.py part|mov [番号,..] [種]  異形の部品（背景なし）と、冒頭の話の絵。もうあるものは飛ばす"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C
src=open('/tmp/kari/gen.py').read(); exec(src[src.index("Q='"):src.index("HP='")])
PN='person, human, face, character, full body, creature, monster, two wings, pair of wings, multiple objects, hands'
PP='no humans, single isolated object, game asset, centered, plain flat grey background, cold moonlight rim light, '
PART=[
 ('demonwing','one single huge demon bat wing, spread wide open, black leathery torn membrane, dark violet veins, long bony fingers with claws, wing root at the bottom right corner, side view'),
 ('whitewing','one single huge angel wing, spread wide open, long layered ivory white feathers, slightly tattered, wing root at the bottom right corner, side view'),
 ('blackwing','one single huge black raven feather wing, spread wide open, long glossy black feathers, falling ragged tips, wing root at the bottom right corner, side view'),
 ('dragontail','one long armored dragon tail, dark silver scales, row of sharp spikes along the top, bladed tip, curving in a gentle S shape, horizontal, thick base on the right side, thin tip on the left'),
 ('wolftail','one long bushy black wolf tail, wild ragged dark fur, horizontal, thick, base on the right side, tip on the left'),
 ('bonearm','one single long skeletal arm, bare bones only, clawed bony fingers spread open, reaching to the left, horizontal, shoulder on the right side, pale bone, faint green glow'),
 ('spikes','cluster of long jagged black iron spikes fanning out, glowing orange molten cracks, like a crown of blades, pointing up and left, base at the bottom right'),
 ('starwing','one single huge wing made of night sky, deep blue translucent membrane full of stars and nebula, crescent shaped silver bones, spread wide open, wing root at the bottom right corner'),
 ('shadowarm','one single very long thin black shadow arm, smoke dissolving, long thin fingers spread, reaching to the left, horizontal, shoulder on the right side'),
 ('bladewing','one single wing made of long black royal swords arranged like feathers, dark crimson and gold trim, spread wide open, wing root at the bottom right corner'),
]
MP='wide cinematic shot, 1800s victorian gothic town at night, muted dark blue palette, single warm lantern light as the only warm color, volumetric fog, dramatic composition, film still, '
MOV=[
 'no humans, empty narrow cobblestone street between tall crooked gothic houses, all doors nailed shut with wooden planks, huge pale full moon behind spires, no lights in any window',
 'a single small brass lantern standing lit on the wet cobblestones in the center of a dark street, countless dark silhouettes of people in top hats and hooded cloaks standing in the fog around it, tiny pale eyes, no faces',
 'lone knight in worn dented steel armor seen from behind, closed great helm, long dark red scarf, tattered cape, brass lantern lit at the belt, long sword in hand, standing in front of a dark street full of fog, low angle',
 'lone knight in worn steel armor and closed great helm, long dark red scarf and tattered crimson cape flowing, swinging one long straight steel sword, wide crescent trail of pale golden light, dark silhouettes in top hats bursting into thousands of glowing orange embers, side view, dynamic, motion',
 'close up of a small lit brass lantern hanging at an armored knight belt, swirling orange embers being sucked into the lantern flame, gauntlet hand protecting it, dark background',
 'knight in steel armor with closed great helm standing small at the bottom of a tall stone wall, lantern on the ground throwing the knight enormous shadow on the wall, the shadow has huge spread wings and long horns and a tail, eerie',
 'back view of a lone knight with a red scarf and a small lantern walking toward an endless crowd of dark silhouettes in a huge gothic city street, enormous moon, vast scale, high angle',
]
kind=sys.argv[1]; only=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 and sys.argv[2] else None; seeds=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 else [5,6]
for sd in seeds:
    for i,it in enumerate(PART if kind=='part' else MOV):
        if only and i not in only: continue
        name=it[0] if kind=='part' else str(i); out=f'/tmp/kari/g/{kind}/{name}_{sd}.png'
        if os.path.exists(out): continue
        d=cut(g(Q+PP+it[1],NEG+', '+PN,1024,1024,sd)) if kind=='part' else g(Q+MP+it,NEG+', modern, cars, bright daylight, smiling, visible face, lighthouse',1344,768,sd)
        if kind=='mov': d['s']={'class_type':'SaveImage','inputs':{'images':['v',0],'filename_prefix':'kari/mov'}}
        o,t=C.run(d); C.fetch(o['s']['images'][0],out); print(name,sd,round(t),flush=True)
