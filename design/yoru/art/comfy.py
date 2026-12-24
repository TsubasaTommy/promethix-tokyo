# small ComfyUI client: images from a prompt, 3D from an image
import json,sys,time,urllib.request as U,urllib.parse as Q,os,uuid
H=__import__('os').environ.get('COMFY','http://127.0.0.1:8188') # ComfyUI の場所
def get(p): return U.urlopen(H+p,timeout=60).read()
def post(p,d): 
    r=U.Request(H+p,json.dumps(d).encode(),{'Content-Type':'application/json'})
    try: return json.loads(U.urlopen(r,timeout=60).read())
    except U.HTTPError as e: raise SystemExit(e.read().decode()[:3000])
def run(g,wait=3600):
    i=post('/prompt',{'prompt':g})['prompt_id'];t=time.time()
    while time.time()-t<wait:
        h=json.loads(get('/history/'+i))
        if i in h:
            s=h[i]['status']
            if s['status_str']!='success': raise SystemExit('FAILED '+json.dumps([m for m in s['messages'] if 'error' in m[0]],ensure_ascii=False)[:2500])
            return h[i]['outputs'],time.time()-t
        time.sleep(2)
    raise SystemExit('timeout')
def fetch(f,to):
    open(to,'wb').write(get('/view?'+Q.urlencode({k:f[k] for k in('filename','subfolder','type')})))
NEG='worst quality, bad quality, low quality, low detail, bad anatomy, extra limbs, extra arms, extra legs, cropped, multiple people, multiple views, reference sheet, text, watermark, signature, nude, nsfw, nipples, cleavage, bare skin, child'
def image(pos,out,seed=1,w=832,h=1216,neg='',n=1):
    g={'c':{'class_type':'CheckpointLoaderSimple','inputs':{'ckpt_name':'AL_Noir_v1.0.safetensors'}},
     'l':{'class_type':'EmptyLatentImage','inputs':{'width':w,'height':h,'batch_size':n}},
     'p':{'class_type':'CLIPTextEncode','inputs':{'text':pos,'clip':['c',1]}},
     'n':{'class_type':'CLIPTextEncode','inputs':{'text':NEG+', '+neg,'clip':['c',1]}},
     'k':{'class_type':'KSampler','inputs':{'seed':seed,'steps':30,'cfg':4,'sampler_name':'dpmpp_3m_sde_gpu','scheduler':'karras','denoise':1,'model':['c',0],'positive':['p',0],'negative':['n',0],'latent_image':['l',0]}},
     'v':{'class_type':'VAEDecode','inputs':{'samples':['k',0],'vae':['c',2]}},
     's':{'class_type':'SaveImage','inputs':{'images':['v',0],'filename_prefix':'kari/'+os.path.basename(out)}}}
    o,t=run(g); r=[]
    for i,f in enumerate(o['s']['images']): p=f'{out}_{i}.png'; fetch(f,p); r.append(p)
    print(out,round(t),'s',r,flush=True); return r
def upload(path):
    b=uuid.uuid4().hex;n='kari_'+os.path.basename(path)
    body=(f'--{b}\r\nContent-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n--{b}\r\nContent-Disposition: form-data; name="image"; filename="{n}"\r\nContent-Type: image/png\r\n\r\n').encode()+open(path,'rb').read()+f'\r\n--{b}--\r\n'.encode()
    return json.loads(U.urlopen(U.Request(H+'/upload/image',body,{'Content-Type':'multipart/form-data; boundary='+b}),timeout=60).read())['name']
def graph3d():
    d=json.load(open('/tmp/kari/wf/a3d.json'));L={l[0]:l for l in d['links']};N={n['id']:n for n in d['nodes']};g={}
    skip={'PreviewImage','MaskPreview'}  # previews pass their input straight through
    def src(l):
        _,a,s=L[l][:3]; n=N[a]
        return src(n['inputs'][0]['link']) if n['type'] in skip else (a,s)
    def add(i):
        if str(i) in g: return
        n=N[i];w=list(n.get('widgets_values') or []);k=[x['name'] for x in n['inputs'] if x.get('widget')]
        if n['type']=='KSampler': w.pop(1)
        g[str(i)]={'class_type':n['type'],'inputs':dict(zip(k,w))}
        for x in n['inputs']:
            if x.get('link'): a,s=src(x['link']);g[str(i)]['inputs'][x['name']]=[str(a),s];add(a)
    add(322);return g
def model(img,out,faces=45000,tex=2048,seed=0,low=False):
    g=graph3d();g['122']['inputs']['image']=upload(img);g['186']['inputs']['target_face_count']=faces;g['288']['inputs']['value']=tex
    if low: g['94']['inputs']['target_resolution']=1024;g['241']['inputs']['resolution']=512
    g['322']['inputs']['filename_prefix']='kari/'+os.path.basename(out)
    for k,s in(('3',56),('18',42),('23',42),('12',43)): g[k]['inputs']['seed']=s+seed
    o,t=run(g);f=next(x for v in o.values() for l in v.values() if isinstance(l,list) for x in l if isinstance(x,dict) and str(x.get('filename','')).endswith('.glb'))
    fetch(f,out+'.glb');print(out,round(t),'s',os.path.getsize(out+'.glb'),flush=True)
