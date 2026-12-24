import sys,subprocess,numpy as np
from scipy.signal import stft
from scipy.ndimage import gaussian_filter1d
D,k,bpm,bounds=sys.argv[1],sys.argv[2],float(sys.argv[3]),[float(x) for x in sys.argv[4].split(',')]; lo=float(sys.argv[5]); hi=float(sys.argv[6]); SR=22050; H=220
x=np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',f'{D}/{k}.mp3','-vn','-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32)
f,t,Z=stft(x,SR,nperseg=2048,noverlap=2048-H); m=np.abs(Z); e=np.geomspace(40,10000,73); B=np.stack([m[(f>=a)&(f<max(b,a+12))].mean(0) for a,b in zip(e,e[1:])]); L=np.log1p(200*B); T=H/SR
on=np.maximum(0,np.diff(L,axis=1,prepend=L[:,:1])).sum(0); on=on-gaussian_filter1d(on,40); on=np.maximum(on,0)
# 拍: 近い範囲で、櫛形にいちばん合う間隔と位置
best=(-1,)
for b in np.arange(bpm-1.5,bpm+1.5,0.02):
    p=60/b/T; n=int((min(hi,len(on)*T)-lo)/T/p)
    for ph in np.linspace(0,p,24,endpoint=False):
        i=(lo/T+ph+np.arange(n)*p).round().astype(int); i=i[i<len(on)-1]; s=(on[i]+0.5*(on[i-1]+on[i+1])).mean()
        if s>best[0]: best=(s,b,lo+ph*T)
_,b,o=best; beat=60/b; bar=beat*4
# 小節の頭: 区切りにいちばん近い位相
ph=min(range(4),key=lambda q:sum(min((c-o-q*beat)%bar,bar-(c-o-q*beat)%bar)**2 for c in bounds)); o=(o+ph*beat)%bar
N=(L-L.mean(1,keepdims=True)); N/=np.linalg.norm(N,axis=0)+1e-6
def sim(a,c,w0,w1):
    i=int(round((a+w0)/T)); j=int(round((c+w0)/T)); n=int((w1-w0)/T); 
    if i<0 or j+n>=N.shape[1]: return -1
    return float((N[:,i:i+n]*N[:,j:j+n]).sum(0).mean())
res=[]
bars=np.arange(int((hi-o)/bar)+1)*bar+o
for a in bars[(bars>=lo)&(bars<hi-70)]:
    for c in bars[bars>a+70]:
        if c>hi: continue
        s=0.6*sim(a,c,0,bar*2)+0.4*sim(a,c,-bar,0); res.append((s,a,c))
res=[q for q in res if q[2]-q[1]>=float(sys.argv[7])]; res.sort(reverse=True); rms=np.sqrt(gaussian_filter1d((m**2).sum(0),int(bar/T/2))); r=20*np.log10(rms/rms.max()+1e-6)
print(k,f'bpm {b:.2f} bar {bar:.4f} 位相 {o:.3f}'); print('  継ぎ目',' / '.join(f'{s:.2f} {a:.2f}→{c:.2f} ({c-a:.0f}s)' for s,a,c in res[:6])); print('  音量',' '.join(f'{int(q)}:{r[int(q/T)]:.0f}' for q in bars[::4] if int(q/T)<len(r)))
hv=[]
for q in bars[2:-2]:
    i=int(q/T); w=int(bar*2/T); hv.append((float(B[:12,i:i+w].mean()-B[:12,max(0,i-w):i].mean()),q))
hv.sort(reverse=True); print('  低音が入る所',' '.join(f'{q:.2f}({v:.3f})' for v,q in hv[:7]))
