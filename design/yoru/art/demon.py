"""demon.py 種類 候補数 [番号,..]  異界の悪魔を描く。種は1枚ごとに変える（題と番号と回数から決めるので、同じ種は2度出ない）。もうあるものは飛ばす"""
import sys,os,zlib; sys.path.insert(0,'/tmp/kari'); import comfy as C
src=open('/tmp/kari/gen.py').read(); exec(src[src.index("Q='"):src.index("SET={")])
NOMAN='human, person, man, woman, 1girl, 1boy, human face, human skin, clothes, coat, robe, dress, top hat, hat, suit, modern, big eyeball, '
DF='no humans, solo, demon, monster, creature, full body, strict side view, facing left, walking, clear readable silhouette, plain flat grey background, cold moonlight rim light, dark gothic horror, two small glowing eyes, '
DB='no humans, solo, colossal demon, boss monster, full body, whole body visible, clear readable silhouette, plain flat grey background, dim cold rim light, dark gothic horror, majestic, elegant, '
FOE={
 0:'small hunched horned imp, crooked long horns, long arms with big claws, goat legs, thin whip tail, shaggy dark fur',
 1:'hellhound running on four legs, curved ram horns, spiked spine, smoldering mane, long tail',
 2:'hulking minotaur demon, enormous bull horns, massive shoulders covered with black fur, dragging a huge iron cleaver, hooves',
 3:'thin goat skull demon, tall straight horns, holding up a burning torch in a long claw, ragged fur, hooves',
 4:'tall mantis demon standing upright, two enormous scythe blade forelimbs, insect legs, horned triangular head',
 5:'gargoyle demon with large folded bat wings, long beak, thin bird legs, long tail, hunched',
 6:'antlered demon walking hunched, blank white bone mask face, four thin crooked arms, bristling fur',
 8:'hulking troll demon, cracked iron bell stuck on its horns, mossy fur, chains, fists dragging on the ground',
 9:'demon made of dripping wax, many burning candles growing from its horns and hunched back, clawed feet',
 10:'giant centipede demon rearing upright, countless legs, long spear shaped spine stinger, armored segments',
 11:'horned owl demon, big ragged wings half spread, carrying a small lit lantern in one talon, long bird legs',
 12:'magma demon made of cracked black rock with glowing orange cracks, knuckle walking on long arms, short horns',
 14:'colossal boulder golem demon with four huge stone arms, two arms raised and two arms dragging, body is a mountain of cracked rocks and spikes, tiny horned skull head, short thick legs',
 15:'anglerfish demon walking on two thick clawed legs, wide fanged jaw, long bent stalk with a glowing star on its head, fins',
 16:'crystal beast demon facing left, body made of jagged black crystal clusters, one enormous crystal lance growing forward from its shoulder pointing left, hunched, four short claws, no human body',
 17:'giant moth demon walking on thin insect legs, huge dusty patterned wings raised, feathery antennae',
 18:'headless hunched demon beast, no head, a floating glowing ring above the empty neck, huge ribcage open like jaws, extremely long arms with claws touching the ground, bristling fur, digitigrade legs',
 20:'colossal bone demon overgrown with horned skulls and spikes, huge skeletal arms, stooping, hooves',
 21:'horned skull demon with a crown of tall fire, tattered wings wrapped around the body, clawed bird feet',
 22:'hunched shadow demon with four extremely long sickle claws dragging on the ground, ragged smoke body, crown of swept back horns, glowing eyes, spine spikes, no human body',
}
BOSS={
 2:'creature made only of six huge ragged grey feathered wings folded over each other like a closed bud, no torso, no arms, no legs, long horns and a shattered broken halo above, claws hanging from the bottom, floating',
 3:'giant demonic toad animal, four legged amphibian, wide warty dark green body low on the ground, enormous wide mouth full of teeth biting a big cracked bronze bell, curled ram horns, webbed claws',
 4:'extremely tall thin crane necked demon, goat skull head far above, small lantern hanging from one horn, ring of old keys around the neck, long digitigrade legs with hooves',
 5:'two headed armored ogre demon, black iron plates fused to the body, four arms all holding greatswords, tusks and horns, wide stance',
 6:'colossal white serpent demon coiled and rising, flowing white fins like endless veils trailing on the ground, crown of pale horns',
 7:'ancient demon tree walking on roots, antler shaped bare branches, dozens of tiny glowing yellow buds, long scythe shaped limbs, hollow trunk mouth',
 8:'giant raven demon, wings folded around the body like a closed umbrella, water dripping from every feather, long beak, horns, tall thin legs',
 9:'towering mass of many horned skulls and ribs fused into one demon, dozens of skeletal arms raised upward, cracked halo behind, closed jaws',
 10:'empty cursed spiked armor demon, no body inside, violet flames pouring out of the helmet and joints, great curved horns, huge jagged greatsword, floating gauntlets',
 11:'drowned demon ferryman, deep sea fish skull head, body of driftwood and boat ribs, dripping seaweed, holding a giant oar with a scythe blade, blue lantern',
 12:'giant spider demon, eight long legs, body covered with a shell of old roof tiles and small chimneys, threads hanging, front view low and wide',
 13:'enormous ape demon, body covered with dozens of wooden festival masks, golden horns, long powerful arms, shaggy black fur, crouching',
 14:'winged gargoyle demon crouching, clutching a small blazing sun inside an iron cage against its chest, huge bat wings spread, light leaking between claws',
 15:'demon king, four gigantic horns forming a crown, huge black wings folded like a throne, heavy ancient armor fused with the body, burning blue greatsword stuck in the ground',
 16:'tarnished golden lion demon, one single white feathered wing, black mane like smoke, broken holy swords stuck in its back, standing on four legs, side view',
 21:'many armed demon like a wheel, dozens of thin arms turning giant concentric golden rings, deer skull head in the center, floating, no legs',
 22:'colossal tortoise demon, shell is a mountain of black crystal, small planets orbiting around the shell, horned head, thick pillar legs, side view',
 23:'giant four legged dragon made of folded black paper, long neck and horned dragon head in side view, many sharp creased origami facets, torn paper wings raised, white ink lines on the paper, prowling',
 24:'skeletal dragon demon, huge bone wings without membrane, long ribcage, dry flowers growing between the bones, bowing head, side view',
 26:'giant dark cocoon hanging in the air wrapped in chains, folded wings and curled horns visible as a shadow through the pale glowing shell, broken halo',
 27:'the demon king, enormous, sitting on a colossal jagged black iron throne, six great curved horns like a crown, vast folded torn wings, armor of black bone fused with the body, a small captive golden sun burning behind the head like a halo, no face only two embers under the horns, clawed hands on the armrests',
}
MQ='masterpiece, best quality, very aesthetic, absurdres, dark fantasy concept art, painterly, cinematic wide shot, blue night, fog, victorian gothic town, no text, '
MOV={
 1:'no humans, view from an empty cobblestone street, the night sky is cracked open like broken black glass, long jagged glowing crimson fissure running diagonally across the whole sky, many tiny winged demons silhouettes flying out of the fissure, red light on the wet roofs, dark muted colors',
 2:'no humans, a crowd of horned demons with small glowing eyes filling a gothic street at night, bat wings, horns, claws, silhouettes in blue fog, one last street lamp going out',
 3:'lone knight in full plate armor and closed helmet seen from behind, long dark red cape, small lit brass lantern at the belt, facing a wall of horned demons with glowing eyes in blue fog',
 4:'knight in full plate armor and closed helmet with long dark red cape swinging a longsword in a wide glowing arc, horned demons turning into orange embers, dynamic, night',
 6:'lone knight in full plate armor from behind walking up a long stone stairway toward a huge pale moon, small lantern at the belt, dark red cape, horned demons lining both sides in fog, gothic spires',
}
BGS={17:'colossal demonic throne hall inside a gothic castle, endless black pillars, broken stained glass windows glowing deep crimson, long stone floor, hanging chains, a faint golden light from the far end, fog',
 1:'gate of the demon world, giant horn shaped stone arches, silent grey ash plain, huge bell towers with motionless bells, dead trees, pale mist, colorless',
 6:'demon festival town at night, crimson banners with thorn patterns, rows of bone lanterns, spiked gothic roofs, crooked towers, smoke, red light'}
SETS={'dbg':(BGS,'masterpiece, best quality, very aesthetic, absurdres, dark fantasy matte painting, wide panorama, no text, no humans, flat ground, ',1536,640,'moon, people, close-up, foreground objects, tilted horizon'),'dfoe':(FOE,DF,896,1024,NOMAN+'front view, facing right'),'dboss':(BOSS,DB,1024,1152,NOMAN+'small, cropped'),'dmov':(MOV,MQ,1536,864,'human face, crowd of people, hat, modern, close-up')}
if __name__=='__main__':
    k=sys.argv[1]; n=int(sys.argv[2]); only=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 else None; L,P,w,h,N=SETS[k]; os.makedirs(f'/tmp/kari/g/{k}',exist_ok=True)
    for a in range(n):
        for i,t in L.items():
            if only and i not in only: continue
            sd=zlib.crc32(f'{k}/{i}/{a}'.encode()); to=f'/tmp/kari/g/{k}/{i:02d}_{a}.png'
            if os.path.exists(to): continue
            d=g((MQ if k=='dmov' else P if k=='dbg' else Q+P)+t,NEG+', '+N,w,h,sd)
            d=d|{'s':{'class_type':'SaveImage','inputs':{'images':['v',0],'filename_prefix':'kari/mov'}}} if k in('dmov','dbg') else cut(d)
            try: o,s=C.run(d,400); C.fetch(o['s']['images'][0],to); print(k,i,a,sd,round(s),flush=True)
            except BaseException as e: print(k,i,a,'NG',str(e)[:300],flush=True)
