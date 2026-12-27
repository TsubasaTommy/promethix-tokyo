"""404 の金文字を作る。隣の Apotheosis の題（tools/title/logo.py）と同じ書体・同じ作り方で、0 の中に題と同じ星を入れる。
使い方: python design/404/mark.py [Apotheosis の場所]   要 numpy・opencv-python・pillow
public/404/mark.webp（色と影）と mark-n.webp（面の向き。赤 = 横, 緑 = 縦。光を滑らせるため）に出す"""
import os, sys
import cv2, numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..')
GAME = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, '../Apotheosis')
W, H, K = 1600, 900, 4
w, h = W * K, H * K
mask = Image.new('L', (w, h), 0)
pen = ImageDraw.Draw(mask)
poly = lambda pts: pen.polygon([(x * K, y * K) for x, y in pts], fill=255)


def star(cx, cy, ry, rx, waist=.12, diag=0):
    for turn, r1, r2, thin in ((0, rx, ry, waist * 1.6), (np.pi / 4, diag, diag, waist * 1.7)):
        if r1:
            t = np.arange(8) * np.pi / 4 + turn
            r = np.where(np.arange(8) % 4 == 0, r1, r2) * 1.0
            r[1::2] = min(r1, r2) * thin
            poly(zip(cx + np.cos(t) * r, cy + np.sin(t) * r))


def rule(x0, x1, y, t):
    c = (x0 + x1) / 2
    poly([(x0, y), (c, y - t / 2), (x1, y), (c, y + t / 2)])


# 字。両端の 4 を少し大きくして、題の A と S のように 0 を抱えさせる
def font(px):
    f = ImageFont.truetype(GAME + '/assets/font/Cinzel.ttf', int(px * K))
    f.set_variation_by_axes([540])
    return f


BASE, BIG, MID = 610, 700, 620
parts = [('4', BIG, 0), ('0', MID, -14), ('4', BIG, 0)]
widths = [font(px).getlength(c) / K for c, px, _ in parts]
x = (W - sum(widths) - 2 * 16) / 2
for (c, px, dy), step in zip(parts, widths):
    pen.text((x * K, (BASE + dy) * K), c, font=font(px), fill=255, anchor='ls')
    if c == '0':
        mid = x + step / 2
        l, t, r, b = font(px).getbbox('0', anchor='ls')
        cy = BASE + dy + (t + b) / 2 / K
    x += step + 16
star(mid, cy, 330, 92, .13, 84)
star(mid, cy, 92, 196, .11)
y = BASE + 96
rule(150, W / 2 - 96, y, 8); rule(W / 2 + 96, W - 150, y, 8)
rule(420, W / 2 - 110, y - 19, 4); rule(W / 2 + 110, W - 420, y - 19, 4)
star(W / 2, y - 6, 62, 86, .14, 27)

m = np.asarray(mask).astype(np.float32) / 255
# 縁からの深さを屋根の高さにする。太い字は、真ん中に稜線が立つ
deep = cv2.distanceTransform((m > .5).astype(np.uint8), cv2.DIST_L2, 5)
roof = cv2.GaussianBlur(np.minimum(deep, 26 * K), (0, 0), 1.2 * K)
gx, gy = (cv2.Sobel(roof, cv2.CV_32F, *d, ksize=3) / 8 for d in ((1, 0), (0, 1)))
n = np.dstack([-gx * 1.5, -gy * 1.5, np.full_like(gx, .62)])
n /= np.linalg.norm(n, axis=2)[..., None]
rng = np.random.default_rng(3)
wide = cv2.GaussianBlur(rng.normal(size=(h // 8, w // 8)).astype(np.float32), (0, 0), 14)
wide = cv2.resize(wide / wide.std(), (w, h))
fine = cv2.GaussianBlur(rng.normal(size=(h, w)).astype(np.float32), (0, 0), 2.4)
light = np.array([-.62, -.58, .52]); light /= np.linalg.norm(light)  # 場面の太陽（左上）
shine = np.sin((n[..., 1] * 2.1 + n[..., 0] * 1.1 + wide * .05) * 3) * .5 + .5  # 磨いた金に映るまわり
yy = np.mgrid[0:h, 0:w][0] / K
v = np.clip(.36 + .60 * (n @ light) + .24 * (shine - .5) + .022 * wide + .012 * fine / fine.std() - .12 * np.clip((yy - 380) / 300, -.6, 1), 0, 1)
ramp = np.array([[0, 34, 22, 18], [.22, 94, 64, 44], [.42, 172, 132, 92], [.60, 226, 194, 146], [.76, 250, 232, 198], [1, 255, 253, 246]], np.float32)
col = np.dstack([np.interp(v, ramp[:, 0], ramp[:, i]) for i in (1, 2, 3)]) * (.6 + .4 * np.clip(deep / (2.6 * K), 0, 1)[..., None])
# 影と、まわりの暗がり
drop = cv2.GaussianBlur(np.roll(m, (7 * K, 4 * K), (0, 1)), (0, 0), 6 * K)
far = cv2.resize(cv2.GaussianBlur(cv2.resize(m, (W, H), interpolation=cv2.INTER_AREA), (0, 0), 34), (w, h))
rim = cv2.GaussianBlur(cv2.dilate(m, np.ones((3 * K, 3 * K))), (0, 0), 1.1 * K)
back = np.clip(1 - (1 - rim * .8) * (1 - drop * .6) * (1 - np.clip(far * 1.2, 0, 1) * .42), 0, 1)
a = m + (1 - m) * back
rgb = (col * m[..., None] + np.array([12, 9, 16]) * ((1 - m) * back)[..., None]) / np.maximum(a, 1e-4)[..., None]
size = (W, H)
out = os.path.join(ROOT, 'public/404/')
Image.fromarray(np.dstack([rgb, a * 255]).clip(0, 255).astype(np.uint8)).resize(size, Image.LANCZOS).save(out + 'mark.webp', quality=88, method=6)
nn = np.dstack([n[..., 0] * .5 + .5, n[..., 1] * .5 + .5, m])
Image.fromarray((nn * 255).astype(np.uint8)).resize((W // 2, H // 2), Image.BOX).save(out + 'mark-n.webp', quality=84, method=6)
