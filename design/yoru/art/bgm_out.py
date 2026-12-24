# 継ぎ目を溶かし込み、音の大きさをそろえて書き出す: bake.py 元のある所 名 a c 出力先
import sys,subprocess,re,numpy as np
D,k,a,c,O=sys.argv[1],sys.argv[2],float(sys.argv[3]),float(sys.argv[4]),sys.argv[5]; SR=48000
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{D}/{k}.mp3','-vn','-ac','2','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).reshape(-1,2).copy()
# 継ぎ目の細かいずれを、立ち上がりの形で合わせる（±90ms）
A=int(a*SR); C0=int(c*SR); beat=60/float(sys.argv[6])
mo=x.mean(1); hp=np.abs(np.diff(mo,prepend=0)); ev=hp[:len(hp)//48*48].reshape(-1,48).mean(1); ev=np.convolve(ev,np.ones(8)/8,'same'); on=np.maximum(0,ev-np.concatenate([np.zeros(8),ev[:-8]]))  # 1ms ごとの立ち上がり
def prof(at,l,h):
    n=np.arange(int(l*1000),int(h*1000)); v=on[np.clip(int(at/48)+n,0,len(on)-1)]; k=np.floor((n/1000%beat)/beat*400).astype(int); q=np.bincount(k,v,400)/np.maximum(1,np.bincount(k,minlength=400)); q=np.convolve(np.tile(q,3),np.hanning(15),'same')[400:800]; return (q-q.mean())/q.std()
pa=prof(A,-6,6); pc=prof(C0,-6,0); R=int(.09/beat*400); s=max(range(-R,R+1),key=lambda r:float((pa*np.roll(pc,-r)).sum())); fit=float((pa*np.roll(pc,-s)).mean()); s=int(s/400*beat*SR); s=0 if len(sys.argv)>7 else s; s=0 if len(sys.argv)>7 else s; C=round((C0+s)/48)*48
f=int(.09*SR); u=np.linspace(0,np.pi/2,f)[:,None]; y=x[:C].copy(); y[-f:]=x[C-f:C]*np.cos(u)+x[A-f:A]*np.sin(u); y=np.concatenate([y,x[A:A+SR]])  # 終わりの先にも頭の続きを置き、形式のずれで継ぎ目が動いても切れないようにする
r=subprocess.run(['ffmpeg','-hide_banner','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-af','ebur128=peak=true','-f','null','-'],input=y.tobytes(),capture_output=True).stderr.decode(); I=float(re.findall(r'I:\s+(-?[\d.]+) LUFS',r)[-1]); P=float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',r)[-1])
g=min(-15-I,-1-P); y*=10**(g/20)
subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(SR),'-ac','2','-i','-','-map_metadata','-1','-c:a','libopus','-b:a','112k',f'{O}/{k}.webm'],input=y.tobytes(),check=True)
# 継ぎ目の前後と、ふだんの1小節の変わり目を比べる
m=y.mean(1); lv=lambda i,j:20*np.log10(np.sqrt((m[i:j]**2).mean())+1e-9); jump=np.abs(np.diff(m[C-200:C+200])).max()/np.abs(np.diff(m[A:A+SR*4])).max()
print(f'{k}: {A/SR:.3f}→{C/SR:.3f} ずれ{s/48:.1f}ms 合い方{fit:.2f} 元{I:.1f}LUFS 上げ下げ{g:+.1f}dB 前後の大きさ {lv(C-SR,C):.1f}/{lv(C,C+SR):.1f}dB 段差比{jump:.2f}')
