# 404 ページの絵・金文字・映像

`public/404/` の元データと作り方です。どれも、隣に置いたゲームのリポジトリ `../Apotheosis` から作ります。`public/404/` は直接編集しません。

| 出力 | 作り方 |
|---|---|
| `scene.webp`（不透明度に、手前の騎士・廃墟・旗の切り抜き）/ `scene.jpg`（WebGL2 が無いときの背景） | `python design/404/scene.py 元の絵.png`（`--see` で切り抜きを `/tmp/404-mask.jpg` に出す） |
| `mark.webp`（金の「404」）/ `mark-n.webp`（面の向き） | `python design/404/mark.py` |
| `rise.mp4`（立ち上がる映像。約2.7秒・音なし） | 下の手順 |
| `cinzel.woff2` | Cinzel（`Cinzel-OFL.txt`）から、題の文字だけを抜いたもの |

Python には numpy・opencv-python・pillow が要ります（`../Apotheosis/.tools/venv/bin/python` に入っている）。

## 元の絵を撮る

ゲームの撮影用の実行体で、始まりの場面（膝をついて、目が灯る前）を 2560×1440 で撮ります。小さい窓は、ほかの窓に隠れると真っ黒になります。

- 漂う粒は、絵に焼き付くと動かないので消しておく。`assets/shaders/motes.wesl` の写しで、`k < 2` の粒の色を 0 にする（ゲーム本体のファイルは変えない）。
- 粒子感と波紋は `DAWN_CUT=grain,ripple` で切る。
- 目の位置と太陽の位置が変わったら、`src/lib/fallen.ts` の `EYE` / `SUN` を直す。

## 映像を撮る

同じ場面を `DAWN_PLAY="new skip 6.75 .0166 .0166 …"` で1コマずつ撮り（225枚）、4〜206 コマを使います。膝をついている間は3コマに1コマを抜き、残りの 163 コマを 60fps でつなぎます。

```sh
ffmpeg -nostdin -y -framerate 60 -i %04d.png \
  -vf "crop=iw:trunc(iw*9/16/2)*2,scale=1600:900:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf 23 -profile:v high \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -movflags +faststart -an public/404/rise.mp4
```
