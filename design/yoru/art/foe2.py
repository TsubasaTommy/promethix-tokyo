"""foe2.py [種,..] 群れの新しい18種類。組1=町の奥 / 組2=星 / 組3=宇宙の果て。並びは 歩く者・四つ足・大男・灯持ち・長物・鳥。もうあるものは飛ばす"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C
src=open('/tmp/kari/gen.py').read(); exec(src[src.index("Q='"):src.index("SET={")])
F2=[
 'gaunt festival villager in a long ragged coat wearing a blank white wooden mask with two eye holes, holding a bent sickle',
 'enormous skeletal boar beast with long tusks, rotten cloth on its back, four legs, running, no human',
 'huge fat bell ringer with an iron bell covering the whole head, heavy chains around the body, dragging a big hammer',
 'tall thin nun in black veil covering the whole face, holding a long candelabra with three burning candles high',
 'very tall slender undertaker in long black coat with a coffin tied on the back, wide brim hat, long shovel like a spear',
 'owl headed scholar in ragged long feathered cloak, hunched, holding a small lit lantern, long thin bird legs',
 'burnt ash golem walker made of cracked black rock with glowing cracks, thin humanoid, stooping, ragged cloth',
 'long many legged scorpion like insect beast with armored shell, low body, running, no human',
 'colossal stone giant with a tiny head and massive arms touching the ground, moss and cracks, stooping',
 'hooded pilgrim with a glowing star shaped lamp on a long pole, long robe full of small holes, no face',
 'tall armored lancer made of black glass with a long thin spear, narrow helmet, cape of shards',
 'moth headed monk with large folded dusty wings as a cloak, thin insect legs, glowing eyes',
 'headless walker in a formal old coat, a small ring of light floating where the head should be, long hanging sleeves',
 'giant skeletal hound with too long neck and long ribs, four legs, running, no human',
 'huge armored knight completely overgrown with bones and skulls, heavy great shield, stooping',
 'faceless priest in long layered robe holding a burning book, thin glowing halo behind the hood',
 'very tall thin shadow figure with extremely long arms and long blade fingers, ragged silhouette, two glowing eyes',
 'skeletal vulture creature walking on two long legs with folded bony wings, long beak skull',
]
if __name__=='__main__':
    for sd in [int(x) for x in (sys.argv[1] if len(sys.argv)>1 else '11').split(',')]:
        for i,t in enumerate(F2):
            out=f'/tmp/kari/g/foe2/{i:02d}_{sd}.png'; os.makedirs(os.path.dirname(out),exist_ok=True)
            if os.path.exists(out): continue
            o,s=C.run(cut(g(Q+FP+t,NEG+', front view, human face, modern, facing right',896,1024,sd))); C.fetch(o['s']['images'][0],out); print(i,sd,round(s),flush=True)
