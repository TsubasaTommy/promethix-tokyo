"""gen.py 種類[,種類] [番号,番号] [種]  元絵を順に描く。もうあるものは飛ばす"""
import sys,os; sys.path.insert(0,'/tmp/kari'); import comfy as C
Q='masterpiece, best quality, very aesthetic, absurdres, dark fantasy concept art, painterly, highly detailed, '
NEG='worst quality, low quality, blurry, text, watermark, signature, frame, border, multiple views, reference sheet, cropped, extra limbs, bad anatomy, nude, nsfw, bare skin, cleavage, breasts, chibi, cute, moe, bright saturated colors, gore, blood, wounds'
def g(pos,neg,w,h,seed,steps=28):
    return {'u':{'class_type':'UNETLoader','inputs':{'unet_name':'FnMoChIrMrgBl5_int8ConvRot.safetensors','weight_dtype':'default'}},'c':{'class_type':'CLIPLoader','inputs':{'clip_name':'qwen_3_06b_base.safetensors','type':'stable_diffusion'}},'a':{'class_type':'VAELoader','inputs':{'vae_name':'qwen_image_vae.safetensors'}},
    'l':{'class_type':'EmptyLatentImage','inputs':{'width':w,'height':h,'batch_size':1}},'p':{'class_type':'CLIPTextEncode','inputs':{'text':pos,'clip':['c',0]}},'n':{'class_type':'CLIPTextEncode','inputs':{'text':neg,'clip':['c',0]}},
    'k':{'class_type':'KSampler','inputs':{'seed':seed,'steps':steps,'cfg':4.5,'sampler_name':'euler','scheduler':'simple','denoise':1,'model':['u',0],'positive':['p',0],'negative':['n',0],'latent_image':['l',0]}},
    'v':{'class_type':'VAEDecode','inputs':{'samples':['k',0],'vae':['a',0]}}}
def cut(d):  # 背景を抜いた絵も一緒に出す
    d.update({'b':{'class_type':'LoadBackgroundRemovalModel','inputs':{'bg_removal_name':'birefnet.safetensors'}},'r':{'class_type':'RemoveBackground','inputs':{'bg_removal_model':['b',0],'image':['v',0]}},
     'i':{'class_type':'InvertMask','inputs':{'mask':['r',0]}},'j':{'class_type':'JoinImageWithAlpha','inputs':{'image':['v',0],'alpha':['i',0]}},'s':{'class_type':'SaveImage','inputs':{'images':['j',0],'filename_prefix':'kari/cut'}}}); return d
HP='solo, full body, adult man fully covered in armor, face hidden, side view, facing right, wide striding stance, legs far apart, both arms held out away from the body, empty hands, no weapon, long torn cape streaming far behind to the left, cold moonlight rim light, plain flat grey background, '
FACE='closed great helm with visor down, small lit brass lantern hanging at the belt, long dark red scarf, '
HERO=[
 FACE+'wandering knight, worn dented grey steel plate armor, chainmail, brown leather belts, short ragged dark red cape',
 FACE+'knight in fluted dark steel and brass gothic armor, long crimson horsehair plume on the helmet, large layered pauldrons, crimson tattered cape',
 FACE+'dragon knight, pale silver scaled armor, dragon head shaped helmet with horns and fins, dragon carved pauldrons, ribbed plates, tattered black cape',
 FACE+'black knight, extremely thick heavy black iron armor, glowing orange embers leaking from the seams between plates, massive pauldrons, burnt black cape',
 FACE+'beast knight, cracked wolf shaped steel helmet, dark fur mantle over the shoulders, jagged black armor, huge clawed left gauntlet, ragged fur cape',
 FACE+'death knight, hollow empty armor filled with pale green ghost light, hooded skull shaped helmet, bone white and black armor, tattered shroud cape dissolving into mist',
 FACE+'demon knight, horned black helmet, purple veins of light on obsidian armor, one single ragged black wing made of cloth on the back, dark violet cape',
 FACE+'demon king, towering crown of horns on the helmet, black and dark crimson royal armor, engraved gold edges, enormous black and red royal cape',
 FACE+'fallen angel knight, ivory and tarnished gold armor, broken cracked halo behind the helmet, large black and white feathered wings, torn pale cape',
 FACE+'star eater knight, midnight blue armor with a starry night sky visible inside the gaps between plates, crescent shaped helmet crest, cape made of night sky and stars',
 'featureless pitch black silhouette of a tall knight, thin white rim light outline only, long dark red scarf glowing faintly, small white lantern light at the belt, black cape dissolving into smoke',
]
FP='no humans, solo, monster, full body, side view, facing left, walking, plain flat grey background, cold moonlight rim light, victorian gothic horror, '
FOE=[
 'hunched townsman turned beast, ragged victorian coat and crooked top hat, long arms with claws, face hidden in shadow with two small pale glowing eyes, holding a pitchfork',
 'gaunt hooded figure wrapped in bandages and ragged priest robes, long thin arms, face hidden in the dark hood with two small glowing eyes, carrying a lit torch',
 'big wolf-like beast walking on two legs, shaggy dark fur, torn coat remains, long claws, two small glowing eyes',
 'tall thin scarecrow-like villager, wide brimmed hat, long tattered coat, holding a rusty scythe, two small glowing eyes in the shadow of the hat',
 'heavy bloated executioner monster, sackcloth hood, leather apron, chains, dragging a large cleaver, two small glowing eyes',
 'crow-like monster in a black feathered cloak, long beak plague mask, thin legs, holding a lantern pole',
]
BP='no humans, scenery, wide panorama, straight horizontal view, level horizon, distant skyline, empty dark ground at the bottom, no moon, atmospheric perspective, dark fantasy matte painting, '
BG=[
 'victorian gothic town at night, rows of tall crooked houses with nailed boards over doors and windows, sharp church spires, blue fog',
 'silent grey town, huge bell towers with motionless bells, bare trees, pale ash grey mist, colorless',
 'sunken gothic town underwater, submerged houses and spires, windows glowing warm under deep teal water, light shafts, drifting seaweed',
 'gothic town mirrored in the sky, upside down houses and spires hanging from above, purple haze, empty gap in the middle',
 'town where time runs backward, broken clock towers, roof tiles and bricks floating upward, sepia and amber fog',
 'gothic town at a strange pale dawn, long rooftops, warm light behind towers, hazy blue and gold sky',
 'festival town at night, countless red paper lanterns and garlands between gothic houses, giant carnival masks on the facades, crimson smoke',
 'sleeping town at night, houses overgrown with giant thorn vines, soft violet and blue dream mist, floating sparks',
 'surface of a burning star, molten orange plains, giant arcs of plasma on the horizon, black cooled rock spires',
 'land of colossal ancient statues of knights standing in teal mist, vast stone plinths',
 'living planet, landscape of fleshy red hills like breathing coral, pulsing veins of light, pillars like ribs, crimson mist',
 'colossal planetary ring road, stone highway made of rocks and dust arching across a black starry sky, giant planet limb, golden light',
 'heavy dark star world, black crystalline spires bent and curving toward one point, distorted blue light',
 'flat paper world, layered cut paper silhouettes of a gothic town, white grey and black, minimal',
 'galaxy of bones, gigantic rib cages and skulls as mountains, ivory dust, starry dark sky',
 'collapsing universe, enormous dark wall of broken architecture closing in from both sides, magenta and violet glow in the gap',
 'inverted pale white world, black sun light, white sky, ruined towers as pale grey silhouettes, ash rising upward',
 'the first narrow alley, victorian gothic houses with nailed boards over the doors, deep red moonlit fog, crooked spires',
]
OP='no humans, solo, giant boss monster, full body, standing, front view, plain flat grey background, dim cold rim light, victorian gothic horror, majestic, elegant, '
BOSS=[
 'towering antlered beast priest, deer skull head with huge antlers, tattered priest robes, long staff with a broken bell',
 'colossal knight of black iron and bronze, metal eagle wings rising from the shoulders, great sword',
 'emaciated tall fallen angel statue, shattered halo, ragged grey wings, cracked marble mask, long robe',
 'enormous fat man in a ruined coat with a giant bronze bell in place of his head, horns',
 'extremely tall thin butler with a very long neck, tall hat covering the face, holding a lantern and a ring of keys',
 'two armored giants fused side by side, only left arms, many gauntlets holding swords',
 'faceless bride, endless white veil covering the whole face and body, huge flowing seamless dress',
 'gaunt gardener with a wide straw hat hiding the face, antler branches growing from the back, giant shears and scythe, coat covered with closed flower buds',
 'judge wearing a robe made of falling rain, huge judge wig, tall black hat, long scrolls of paper hanging, holding a closed umbrella',
 'choir of hooded veiled statues merged into one giant figure, many raised arms, cracked halo',
 'hollow knight armor stuffed with torn paper scrolls and name tags, holding a rusted sword',
 'traveler knight in a drowned dark blue cloak, wide hat, lantern and long oar shaped scythe, dripping mist',
 'weaver woman giant, long black dress, veil over the face, six thin long arms holding threads, roof tiles woven into cloth',
 'fat town mayor in a fur robe, stacked layers of carnival masks as face, golden horns, ornate cane',
 'merchant in a long coat and tall hat, a blazing small sun halo behind the head, face in shadow, box of lanterns on the back',
 'sleepless king, huge crown sinking over the face, rusted royal plate armor, long torn robe, great sword',
 'hero knight in tarnished golden armor, closed helm, single white wing, broken holy sword, faded blue cape',
 'gigantic black beast on four legs, moose antlers, shaggy fur, holding a glowing crescent moon in its jaws',
 'guardian of a star, armor of blackened gold with molten orange light inside, ring of fire halo, giant spear',
 'knight in dented grey steel plate armor and dark red cape, closed great helm, lantern at the belt, long sword, like a mirror of the hero, blue ghost light',
 'walking cathedral made of gigantic ribs and bones, stained glass between the ribs, crown of spires, bone wings',
 'giant hooded porcelain doll in a long robe, veil over the face, many thin arms turning large concentric golden rings',
 'giant matriarch in heavy layered black dress like a mountain, veil and iron crown, small planets orbiting around',
 'paper thin flat figure, extremely tall, folded paper body, tall hat, unrolled scroll arms, black and white',
 'ancient dead traveler knight skeleton in rusted armor, covered with dust and dry flowers, scythe used as a cane',
 'stone giant with four enormous arms, body made of castle walls and bricks, iron plates',
 'huge cocoon of pale veils floating, faint silhouette of light inside, thin broken halo, long trailing cloth',
 'tall figure in a long nailed coat and wide hat, face completely hidden in darkness, old lantern in hand, wooden boards and nails in the back',
]
SET={'hero':(HERO,HP,896,1152,'weapon, sword, front view, skirt, high heels, woman, 1girl'),'foe':(FOE,FP,896,1024,'front view, human face'),'bg':(BG,BP,1536,640,'moon, people, close-up, foreground objects, tilted horizon'),'boss':(BOSS,OP,1024,1152,'human face, woman face, small')}
if __name__=='__main__':
    kinds=sys.argv[1].split(','); only=[int(x) for x in sys.argv[2].split(',')] if len(sys.argv)>2 and sys.argv[2] else None; seed=int(sys.argv[3]) if len(sys.argv)>3 else 11
    for k in kinds:
        L,P,w,h,N=SET[k]
        for i,t in enumerate(L):
            if only and i not in only: continue
            to=f'/tmp/kari/g/{k}/{i:02d}_{seed}.png'
            if os.path.exists(to): continue
            d=g(Q+P+t,NEG+', '+N,w,h,seed)
            d=d|{'s':{'class_type':'SaveImage','inputs':{'images':['v',0],'filename_prefix':'kari/bg'}}} if k=='bg' else cut(d)
            try: o,s=C.run(d,400); C.fetch(o['s']['images'][0],to); print(k,i,round(s),flush=True)
            except BaseException as e: print(k,i,'NG',str(e)[:300],flush=True)
