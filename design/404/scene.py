"""404 の場面の絵を作る。使い方: python design/404/scene.py 元の絵.png   要 numpy・opencv-python・pillow
元の絵は、Apotheosis の始まり（膝をついた騎士。目が灯る前。漂う粒なし）を撮ったもの。撮り方は design/404/README.md。
public/404/scene.webp に、手前にあるもの（騎士・廃墟・旗と剣）を不透明度に入れて出す。金文字を、その後ろに立たせるため"""
import os, sys
import cv2, numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
im = cv2.imread(sys.argv[1])
h0, w0 = im.shape[:2]
ch = round(w0 * 9 / 16)  # 16:9 に切る（上下を同じだけ）
im = im[(h0 - ch) // 2:(h0 - ch) // 2 + ch] if h0 > ch else im
W, H = 2560, 1440
im = cv2.resize(im, (W, H), interpolation=cv2.INTER_AREA)
small = cv2.resize(im, (1280, 720), interpolation=cv2.INTER_AREA)
h, w = small.shape[:2]
yy, xx = np.mgrid[0:h, 0:w]
u, v = xx / w, yy / h
FG, BG, PF, PB = cv2.GC_FGD, cv2.GC_BGD, cv2.GC_PR_FGD, cv2.GC_PR_BGD
g = np.full((h, w), PB, np.uint8)
luma = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255
box = lambda a, b, c, d: (u > a) & (u < c) & (v > b) & (v < d)
g[box(.40, .36, .70, .82) | box(.58, .22, .63, .5) | box(.63, .33, .73, .62) | box(.735, .39, .93, .62)] = PF
g[(luma < .13) & box(.58, .22, .93, .62)] = FG
g[(luma < .10) & box(.47, .38, .66, .8)] = FG
g[box(0, 0, 1, .20) | box(.20, 0, .46, .40) | box(.93, 0, 1, .5) | box(.67, 0, 1, .33)] = BG
g[v > .62] = FG
cv2.grabCut(small, g, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
m = np.isin(g, (FG, PF)).astype(np.uint8)
n, lab, st, _ = cv2.connectedComponentsWithStats(m)
m = np.isin(lab, [k for k in range(1, n) if st[k, 4] > 1200]).astype(np.uint8)
# 騎士は、元の絵の輪郭を重ねて足す（たてがみの光る縁は、空と見分けがつかない）
GAME = os.path.join(ROOT, '../Apotheosis')
art = cv2.imread(GAME + '/art/cast/hero/kneel.png', cv2.IMREAD_UNCHANGED)
ys, xs = np.where(art[..., 3] > 128)
art = art[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
gray, best = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32), (-1,)
for tall in range(290, 350, 2):
    k = tall / art.shape[0]
    t = cv2.resize(art, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    r = cv2.matchTemplate(gray, cv2.cvtColor(t[..., :3], cv2.COLOR_BGR2GRAY).astype(np.float32), cv2.TM_CCOEFF_NORMED, mask=(t[..., 3] > 128).astype(np.float32))
    r[~np.isfinite(r)] = -1
    _, top, _, at = cv2.minMaxLoc(r)
    best = max(best, (top, at, tall), key=lambda b: b[0])
print('騎士の重なり', best)
(x, y), k = best[1], best[2] / art.shape[0]
t = cv2.resize(art[..., 3], None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
m[y:y + t.shape[0], x:x + t.shape[1]] |= (t > 110).astype(np.uint8)
m = cv2.GaussianBlur(cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC), (0, 0), 1.3).clip(0, 1)
# 不透明度 0 の画素の色が捨てられないように、少しだけ残す
a = (24 + m * 231).astype(np.uint8)
out = np.dstack([im[..., ::-1], a])
Image.fromarray(out).save(os.path.join(ROOT, 'public/404/scene.webp'), quality=86, method=6, exact=True)
Image.fromarray(out[..., :3]).resize((1600, 900), Image.LANCZOS).save(os.path.join(ROOT, 'public/404/scene.jpg'), quality=80, optimize=True, progressive=True)
if '--see' in sys.argv:
    see = im[..., ::-1] * (.25 + .75 * m[..., None]) + np.array([0, 90, 0]) * (1 - m[..., None])
    Image.fromarray(see.clip(0, 255).astype(np.uint8)).resize((1600, 900)).save('/tmp/404-mask.jpg')
