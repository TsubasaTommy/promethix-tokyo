# 形 3・5「夜の地球」「夜の街」 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 背面ステージの形 3（Works）を日本が正面の「夜の地球」に、形 5（Process）を奥から手前へ大通りが伸びる「夜の街」に作り変え、本文の見せ方もそれに合わせる。

**Architecture:** 地球は NASA の夜の地球の画像からオフラインで点の表（`public/stage/earth.bin`）を作り、両レンダラーが粒の乱数シードで引く。街は数式だけで作る。形の寸法は新しい `src/lib/stage/geo.ts` に集約し、TS（見せ場・仕掛け）と GLSL/WGSL（シェーダーに文字列で埋め込む）の両方がそこから取る。粒ごとの色は新しい `shapeColor()` で返す。

**Tech Stack:** Astro 6 / TypeScript strict / WebGPU（WGSL）/ WebGL2（GLSL ES 3.0）/ sharp（既存の依存。生成スクリプト用）

**Spec:** `docs/superpowers/specs/2026-12-08-earth-city-shapes-design.md`（実装者は必ず両方を読む）

## Global Constraints

- 形の式は `webgl2.ts`（GLSL）と `webgpu.ts`（WGSL）で同じにする。寸法の数値は `geo.ts` から埋め込み、手で写さない。
- `shape(i, a, b)` は粒の乱数シードと時刻だけの純関数のまま。粒の番号・前フレームの状態に依存しない（フィナーレがシードを組み替えて呼ぶため）。
- 外部ライブラリを追加しない。実行時に外部から何も取らない（`earth.bin` は同じオリジンから）。
- 3・5 の火は「炎」ではなく「灯」。燃えている地球・街に見えたら失敗。
- Works の4つの部分は実在の都市に置かない。ラベルも付けない。
- 夜の地の上の小さな文字の強調は `--gold`。`--ember` と 6 章の色は線・光の点・面にだけ使う。
- アニメーションは `opacity` / `transform`（と色）だけ。`backdrop-filter`・動く `filter` は使わない。
- `prefers-reduced-motion` の既存の挙動（時間を止めて変化時だけ1枚描く）を壊さない。
- 縁の色（`MOODS.tint`）: 3 は菫 `#7a3cff`、5 は紅紫 `#ff3fb4` のまま。
- 作業ブランチは `feat/earth-city`（`main` から切る）。コミットは各タスクの最後に行ってよい。push はしない。
- 検証の基本は `pnpm build`（テストランナーはない）。

## Review Focus

1. **`earth.bin` の読み込み前・失敗時**: ステージは止まらず、形 3 は淡い球で描かれる。→ Task 4・5 に「`?earth=off` で読み込みを止めて確かめる」手順を入れる。
2. **フィナーレの小さな地球と街**: 回らず、日本が正面のまま。→ Task 4・5 の確認手順。
3. **縦長（スマホ幅）**: 地球・街が本文の背面で強すぎない（`LAYOUT_TALL` の不透明度）。→ Task 3 の値、Task 8 の確認。
4. **動きを減らす設定**: 地球・街が目標点に静止した1枚で描かれる。街の車の流れも止まる。→ Task 8 の確認。
5. **形 2→3・3→4・4→5・5→6 の補間の途中**: 回転の止まり方と色の混ざり方が不自然に跳ねない。→ Task 3・8 の確認。

---

## ファイル構成

| ファイル | 役割 | 新規/変更 |
|---|---|---|
| `design/earth/earth-at-night-2048.jpg` | 元画像（パブリックドメイン） | 新規 |
| `design/earth/README.md` | 出典と再生成手順 | 新規 |
| `scripts/generate-earth.mjs` | 画像 → `public/stage/earth.bin`。`--check` で検証 | 新規 |
| `public/stage/earth.bin` | 点の表（生成物。コミットする） | 新規 |
| `src/lib/stage/geo.ts` | 地球・街の寸法と、TS 版の点の式、GLSL/WGSL に埋め込む定数の文字列 | 新規 |
| `src/lib/stage/earth.ts` | `earth.bin` の読み込みと復号 | 新規 |
| `src/lib/ember-shapes.ts` | 形の名前の変更、Works の弧の色 | 変更 |
| `src/lib/stage/scene.ts` | 回転を止める表 `SPIN`、`LAYOUT_*` の 3・5 | 変更 |
| `src/lib/stage/webgl2.ts` | 形 3・5、`shapeColor`、地球テクスチャ、フィナーレの例外 | 変更 |
| `src/lib/stage/webgpu.ts` | 形 3・5、`shapeColor`、地球バッファ、`MOODS`、熱、星座線、フィナーレの例外 | 変更 |
| `src/lib/stage/flares.ts` | `clusterCenter` / `pathPoint` の中身、見せ場 10 種類 | 変更 |
| `src/lib/stage/gimmicks.ts` | `PART_COLORS` を部分ごとの色に | 変更 |
| `src/pages/index.astro` | Works・Process の本文の見せ方 | 変更 |
| `CLAUDE.md` / `package.json` | 記述の更新 / `gen:earth` | 変更 |

## 共通の取り決め（全タスクがこれに従う）

**点の表 `earth.bin` の形式**
- 8192 レコード × 4 × int16（リトルエンディアン）= 65536 バイト。ヘッダーなし。
- 1レコード = `x, y, z, w`。`x,y,z` は単位ベクトル × 32767（snorm16）。**東京が `TOKYO_FRONT` を向くように、生成時に回転済み**。`w = kind * 10000 + round(bright * 9999)`。
- 並びの順と数（定数として固定）: 陸 `EARTH_LAND = 2867` → 街明かり `EARTH_LIGHT = 4915` → 東京の芯 `EARTH_TOKYO = 410`。kind はそれぞれ 0 / 1 / 2。
- 東京: 北緯 35.68°・東経 139.77°。正距円筒図法の画素 (u, v) ↔ 経度 = u / W × 360 − 180、緯度 = 90 − v / H × 180。

**`geo.ts` の値（ワールド単位。形のローカル座標）**
- `EARTH_R = 1.6`、`TOKYO_FRONT = normalize(0, 0.25, 1)`（+z がカメラ側。`CAMERA_Z = 10`）。
- 揺れ: `swayAngle(time) = 0.3 * sin(time * 0.12)`（ヨー。y 軸まわり）。陸・街明かり・東京・大気には掛ける。弧の先端には掛けない。
- 弧の先端 `ARC_TIPS[k] = normalize(TOKYO_FRONT * 1.6 + D[k]) * EARTH_R * 1.75`、`D = [(-1.1, 0.8, 0), (1.1, 0.9, 0), (1.2, -0.7, 0), (-1.0, -0.8, 0)]`。
- 弧の点 `arcPoint(k, s, sway)`: 2次ベジェ。始点 = 揺れを掛けた `TOKYO_FRONT * EARTH_R`、終点 = `ARC_TIPS[k]`、制御点 = `normalize(始点 + 終点) * EARTH_R * 1.55`。
- 街: ローカル座標（x 横、h 高さ、z 奥行き。z = −3 が奥、+3 が手前）を X 軸まわりに `CITY_TILT = 0.62` 傾ける。`tilt(x, h, z) = (x, h·cosθ − z·sinθ, h·sinθ + z·cosθ)`。
- 大通り `cityPoint(t) = tilt(0.35 * sin(t * π * 1.2), 0, mix(−3, 3, t))`。
- 5つの塔: 大通りの `t_k = (k + 0.5) / 5` の脇。x は大通りから交互に ±0.6、高さ `1.2 + 0.1 * k`。
- 街の範囲: x ∈ [−2, 2]、z ∈ [−3, 3]、ふつうのビルの高さは 0.15〜0.9。

**シェーダーの関数**
- WGSL: `fn shapeColor(i: i32, a: vec4f, b: vec3f, time: f32) -> vec4f`（rgb はリニア、w は混ぜる量 0〜1）。
- GLSL: `vec4 shapeColor(int i, vec4 a, vec3 b)`。
- 3・5 以外は `vec4(0)` を返す。粒の色は `mix(col, sc.rgb, sc.a)`。`sc` は `i0` と `i1` の結果を形の補間 `t` で混ぜたもの。
- 地球の表の引き方: `r = fract(a.x * 7.13 + a.y * 3.71 + b.x * 1.37)`。陸 = `floor(r * LAND)`、街明かりと東京 = `LAND + floor(r * (LIGHT + TOKYO))`。
- 形 3 の粒の振り分け（`a.w`）: `< 0.2` 大気の縁 / `< 0.5` 陸 / `< 0.9` 街明かり・東京 / それ以外は弧（4本を `floor(b.z * 4)` で選ぶ）。
- 形 5 の粒の振り分け（`a.w`）: `< 0.35` 窓 / `< 0.5` 輪郭 / `< 0.75` 大通り（`b.z < 0.5` が手前へ来る車線）/ `< 0.85` 塔の頂 / それ以外は通りの格子。
- 裏の半球: 揺れを掛けたあとの方向 `d` に対して、不透明度に `smoothstep(-0.15, 0.25, d.z)` を掛ける。

**色（spec 6 章。`linear()` でリニアにして使う）**
- 地球: 大気 `#7a3cff`（縁ほど藍 `#1e2f6b` へ）/ 陸 `#1e2f6b` / 街明かり `#ffb347`〜`#ffd58a`（明るさで補間）/ 東京 `#fff1cf`。
- 弧と Works の分類 0〜3: `WORKS_ARC_COLORS = ['#ffd58a', '#ffb347', '#ff8a3d', '#fff1cf']`。
- 街: 窓 `#ffc778`（`b.y < 0.18` の粒は `#dfe8ff`）/ 輪郭 `#2a2f6e` / ネオン `#ff3fb4`（窓の粒のうち `b.x > 0.95`）/ 手前へ来る車線 `#f4f1ff` / 奥へ向かう車線 `#ff3b3b` / 塔の頂 `#ffd58a` / 通りの格子 `#ffd58a`（不透明度 0.25）。

---

### Task 1: 地球の点の表を作る

**Files:**
- Create: `design/earth/earth-at-night-2048.jpg`, `design/earth/README.md`, `scripts/generate-earth.mjs`, `public/stage/earth.bin`
- Modify: `package.json`（scripts に `"gen:earth": "node scripts/generate-earth.mjs"`）

**Interfaces:**
- Produces: `public/stage/earth.bin`（「共通の取り決め」の形式）

- [ ] **Step 1: ブランチを切り、元画像を置く**

```bash
git switch -c feat/earth-city
mkdir -p design/earth
curl -sL -A 'Mozilla/5.0' -o design/earth/earth-at-night-2048.jpg "https://commons.wikimedia.org/w/thumb.php?f=The_earth_at_night.jpg&w=2048"
file design/earth/earth-at-night-2048.jpg
```
Expected: `JPEG image data ... 2048x1024`

- [ ] **Step 2: `--check` を先に書く**

`scripts/generate-earth.mjs --check` は `public/stage/earth.bin` を読んで次を確かめ、1つでも外れたら終了コード 1 で理由を出す。
- サイズが 65536 バイト。
- 各レコードのベクトルの長さが 0.98〜1.02。
- kind の並びが 陸 2867 → 街明かり 4915 → 東京 410。
- 東京の芯 410 点がすべて `TOKYO_FRONT` から角度 3° 以内。
- 街明かりのうち、`TOKYO_FRONT` から 25° 以内（日本の周辺）にある点が 20% 以上（日本の重みが効いているか）。
- 陸の点の z（カメラ側）の平均が 0 より大きい（正面の半球の重みが効いているか）。

Run: `node scripts/generate-earth.mjs --check`
Expected: `earth.bin` がまだないので FAIL。

- [ ] **Step 3: 生成部分を書く**

- sharp で `design/earth/earth-at-night-2048.jpg` を raw RGB で読む。
- 陸のマスク: 青チャンネルが 38 以上、かつ明るさ（輝度）が 0.35 未満の画素を「陸の地肌」とする。値は画像を見て調整してよい。海はほぼ黒い藍で、陸はやや明るい青。
- 街明かりの重み: `max(0, 輝度 − 0.3)²`。さらに `TOKYO_FRONT` から 40° 以内の画素は重みを 6 倍、カメラから見て裏の半球（回転後の z < 0）の画素は重みを 0.15 倍にする。
- 陸の重みも、裏の半球は 0.3 倍にする。
- どちらも、緯度による画素面積の偏りを `cos(緯度)` で補正する。
- 東京の芯: 東京から半径 1.2° 以内に一様に置く。
- 標本の取り方: 重みの累積分布から乱数で引く。シードを固定した乱数（mulberry32 など）を使い、生成のたびに同じ結果にする。
- 回転: 東京の方向を `TOKYO_FRONT` に移す回転を、すべての点に掛ける。北が上のままになるように、y 軸まわり → x 軸まわりの順に回す。
- 書き出したら、続けて `--check` と同じ検証を走らせる。

- [ ] **Step 4: 生成と検証**

Run: `node scripts/generate-earth.mjs && node scripts/generate-earth.mjs --check`
Expected: `ok` と、kind ごとの数が出る。

- [ ] **Step 5: README を書いてコミット**

`design/earth/README.md` に次を書く。
- 出典: NASA Earth Observatory / NOAA NGDC「Earth at Night」（2012年）、パブリックドメイン。取得元は Wikimedia Commons の `File:The_earth_at_night.jpg`。
- 取得コマンド（Step 1）。
- 再生成の手順: `pnpm gen:earth`。

```bash
git add design/earth scripts/generate-earth.mjs public/stage/earth.bin package.json
git commit -m "夜の地球の点の表を生成するスクリプトとデータを追加する"
```

---

### Task 2: 寸法の単一ソース `geo.ts` と読み込み `earth.ts`

**Files:**
- Create: `src/lib/stage/geo.ts`, `src/lib/stage/earth.ts`
- Modify: `src/lib/ember-shapes.ts`, `src/pages/index.astro`（`SHAPES.clusters` → `SHAPES.earth`、`SHAPES.path` → `SHAPES.city`）, `src/lib/stage/flares.ts:81,90`

**Interfaces:**
- Produces（`geo.ts`）:
  - `EARTH_R`, `TOKYO_FRONT: Vec3`, `ARC_TIPS: Vec3[]`, `CITY_TILT`
  - `EARTH_LAND = 2867`, `EARTH_LIGHT = 4915`, `EARTH_TOKYO = 410`, `EARTH_N = 8192`
  - `swayAngle(time: number): number`
  - `arcPoint(k: number, s: number, sway: number): Vec3`
  - `cityPoint(t: number): Vec3`
  - `towerTop(k: number): Vec3`
  - `GEO_WGSL: string`, `GEO_GLSL: string`: 上の定数と `arcPoint` / `cityPoint` / `tilt` / `towerTop` の同じ式を、それぞれの言語で書いた文字列。`webgpu.ts` / `webgl2.ts` が shape の前に埋め込む。
- Produces（`earth.ts`）: `loadEarth(): Promise<Float32Array | null>`。`/stage/earth.bin` を取り、`EARTH_N * 4` の Float32Array（xyz は単位ベクトル、w は `kind + bright * 0.999`）にして返す。失敗したとき、サイズが違うとき、URL に `?earth=off` があるときは `null` を返す。例外は投げない。
- Produces（`ember-shapes.ts`）: `SHAPES.earth = 3`, `SHAPES.city = 5`, `WORKS_ARC_COLORS: readonly string[]`（4色）
- `flares.ts`: `clusterCenter(k) = ARC_TIPS[k]`、`pathPoint(t) = cityPoint(t)`。名前は残し、中身だけ geo.ts に任せる。

- [ ] **Step 1: geo.ts を「共通の取り決め」の値で書く。`ember-shapes.ts` を改名し、コメントを新しい形に合わせる。index.astro の参照と `data-ember-part` の説明コメントを直す。flares.ts の2関数を差し替える**
- [ ] **Step 2: earth.ts を書く**（fetch → `arrayBuffer` → `Int16Array` → 復号）
- [ ] **Step 3: ビルドを通す**

Run: `pnpm build`
Expected: エラーなし。この時点では見た目に変化はない。見せ場と仕掛けの位置は新しい座標になるが、形はまだ古い。

- [ ] **Step 4: コミット** — `git commit -am "地球と街の寸法を geo.ts にまとめ、形の名前を改める"`（新規ファイルは `git add` してから）

---

### Task 3: 回転を止める・配置

**Files:**
- Modify: `src/lib/stage/scene.ts:40-61`（`LAYOUT_*`）, `scene.ts:518-523`（回転）

**Interfaces:**
- Produces: `SPIN: number[]`（長さ 8 = `[1, 1, 1, 0, 1, 0, 1, 0]`）。今の `spin` に `lerp(SPIN[k0], SPIN[k1], tt)` を掛ける。その値が 0 に近づくときは、フィナーレと同じく「近いほうの 0 / 2π へほどく」。フィナーレの回転の扱いは、この表の 7 番が 0 であることでまとめてよい（`fin` の分岐を置き換える）。

- [ ] **Step 1: 実装**
  - `rx`（上下のゆらぎ）も 3・5 では 0 にする。
  - `LAYOUT_WIDE[3] = [2.9, 0.1, 0.9, 0.75]`、`LAYOUT_WIDE[5] = [3.2, 0.0, 0.85, 0.8]`。
  - `LAYOUT_TALL[3] = [0, 0.2, 0.6, 0.32]`、`LAYOUT_TALL[5] = [0.6, 0, 0.55, 0.3]`。
  - これらは目安なので、Task 8 で目で見て詰める。
- [ ] **Step 2: `pnpm build` が通る**
- [ ] **Step 3: コミット** — `"地球と街のシーンでは火の核の回転を止める"`

---

### Task 4: WebGL2 版の地球と街

**Files:**
- Modify: `src/lib/stage/webgl2.ts`（`baseShape` の 3・5、`finale`、頂点シェーダーの色、`EMBER_FRAG`、`createWebGL2`）

**Interfaces:**
- Consumes: `GEO_GLSL`, `EARTH_*`（geo.ts）、`loadEarth()`（earth.ts）
- Produces: `uniform highp sampler2D uEarth`（RGBA32F、128×64、`texelFetch(uEarth, ivec2(idx % 128, idx / 128), 0)`）、`uniform float uEarthReady`、`vec4 shapeColor(int i, vec4 a, vec3 b)`、varying `vec4 vTint`

- [ ] **Step 1: 形 3 を書く**
  - 振り分けは「共通の取り決め」どおり。
  - 大気の縁: 半径 `EARTH_R * (1.03 + 0.05 * b.x)`。方向は、z 軸（カメラ）に対する角度が大きいほど多く置く（例: `z = (1 − pow(a.y, 0.35)) * 0.6` にして輪郭へ寄せる）。
  - `uEarthReady < 0.5` のとき、陸と街明かりの粒は `sphereDir(a.x, a.y) * EARTH_R` に置き、不透明度は 0.35 にする。
  - 弧の粒は `arcPoint(k, b.x, sway)`。不透明度は 0.6。
- [ ] **Step 2: 形 5 を書く**
  - 窓: ビルを格子 `floor((x + 2) / 0.5) × floor((z + 3) / 0.5)` の区画とする。区画ごとの高さは、区画の番号から作るハッシュで決める。窓の粒は区画の4面のどれかの壁面に置く。点滅は `step(0.15, fract(hash + uTime * 0.03))`。
  - 輪郭: 区画の縦の稜線と屋上の縁。
  - 大通り: 位置は `cityPoint(fract(b.x + uTime * 0.05 * dir))`。手前へ来る車線は dir = +1 で x を +0.12 ずらし、奥へ向かう車線は dir = −1 で x を −0.12 ずらす。
  - 塔の頂: `towerTop(k)` のまわりに置く。
  - 通りの格子: z = 0 の面の、0.5 刻みの線の上に置く。
  - 大通りの上（|x − 大通りの x| < 0.3）にはビルを建てない。
- [ ] **Step 3: `shapeColor` を書き、頂点シェーダーで `vTint` を混ぜて渡す。`EMBER_FRAG` で `col = mix(col, vTint.rgb, vTint.a)` にする**
- [ ] **Step 4: フィナーレの例外** — `finale()` の `rot(...)` を、`gi == 3 || gi == 5` のときは掛けない
- [ ] **Step 5: 地球の表を読み込む**
  - 読み込むまでは 1×1 のテクスチャを結び、`uEarthReady = 0` にしておく。
  - `createWebGL2` は同期関数のまま、`loadEarth().then(...)` でテクスチャを差し替えて `uEarthReady = 1` にする。
  - 読み込み後の描画のきっかけ: 動きを減らす設定では「変化があったときだけ描く」ので、差し替えたあと1枚描き直す必要がある。scene.ts 側の再描画の要求関数を使い、なければ足す。
- [ ] **Step 6: 確かめる**
  - `pnpm build` が通る。
  - `pnpm dev` を開き、`/?stage=webgl2` で Works と Process までスクロールする。
  - 地球: 丸い輪郭、日本が正面、街明かりが琥珀に見える。
  - 街: 奥から手前へ伸びる大通り、白と赤の車線が見える。
  - `/?stage=webgl2&earth=off` で、淡い球になってエラーが出ない。
  - Contact まで行って、小さな地球と街が回らない。
- [ ] **Step 7: コミット** — `"WebGL2 版の形 3・5 を夜の地球と夜の街にする"`

---

### Task 5: WebGPU 版の地球と街

**Files:**
- Modify: `src/lib/stage/webgpu.ts`（`baseShape` / `finale`、SIM と PARTICLE のシェーダー、`MOODS[3]`・`MOODS[5]`、熱を積む式、`LINES_WGSL`、バインドグループ）

**Interfaces:**
- Consumes: `GEO_WGSL`、`EARTH_*`、`loadEarth()`、`WORKS_ARC_COLORS`
- Produces:
  - WGSL `@group(0) @binding(5) var<storage, read> earth: array<vec4f>`（SIM）、`@binding(3)`（PARTICLE）。
  - `F` に地球の準備状態を入れる。`U` の空いている成分を使い、なければ足す。
  - `fn shapeColor(...)`。

- [ ] **Step 1: 形の WGSL を SIM と PARTICLE の両方から使えるようにする**
  - `baseShape` / `finale` / `shape` / `shapeColor` と、その補助（`sphereDir` / `rot` / `GEO_WGSL`）を1つの文字列 `SHAPE_WGSL` にまとめ、両方のシェーダーに埋め込む。
  - PARTICLE の頂点シェーダーでは、`F.params.x`（形の状態）から `i0` / `i1` / `t` を SIM と同じ式で求め、`shapeColor` を混ぜる。補間の式（`st` / `t`）は関数にして共有する。
  - 色を混ぜるのは形の粒だけ。炎の粒（`isFlame`）には混ぜない。
- [ ] **Step 2: 形 3・5 の式を Task 4 と同じ数式で書く**（`uTime` → `time`。フィナーレの例外も同じ）
- [ ] **Step 3: 地球のバッファ**
  - 最初は `EARTH_N * 16` バイトのゼロのバッファを作って結ぶ。
  - `loadEarth()` が値を返したら `writeBuffer` で書き込み、準備状態を 1 にする。
  - バッファは差し替えずに中身だけ書くので、バインドグループを作り直す必要はない。
- [ ] **Step 4: 灯にする**
  - `MOODS[3] = { buoyancy: 0.05, cool: 0.7, vorticity: 2, flicker: 0.2, swirl: 0, radial: 0.25, wind: 0, drag: 0.8, tint: '#7a3cff', tintAmount: 0.5, axis: [0, 1, 0], twinkle: 0.45, life: 1.2, volume: 0.15 }`
  - `MOODS[5] = { buoyancy: 0.3, cool: 0.75, vorticity: 2, flicker: 0.2, swirl: 0, radial: 0, wind: 0, drag: 0.7, tint: '#ff3fb4', tintAmount: 0.4, axis: [0, 1, 0], twinkle: 0.5, life: 1.0, volume: 0.12 }`
  - 熱を積む式（`give`）に、形ごとの倍率を掛ける。3・5 は 0.25、ほかは 1。形の補間で混ぜる。
  - 炎の粒の生まれる割合の調整が MOODS で足りなければ、同じ倍率を炎の粒の不透明度にも掛ける。
- [ ] **Step 5: 星座線を「東京からの4本の弧」にする**
  - `LINES_WGSL` の `node(k)` を `ARC_TIPS[k]` にする。
  - 線 `ii` は「始点 → 先端 k」にする。始点は、揺れを掛けた東京（`arcPoint(k, 0, sway)`）。
  - 線の色と、先端の星の色は `WORKS_ARC_COLORS[k]`。
  - 線は直線のままでよい。弧の形は粒が描く。
- [ ] **Step 6: 確かめる**
  - `pnpm build` が通る。
  - WebGPU 版（Chrome）で Task 4 Step 6 と同じ項目を見る。
  - 加えて: 炎が立ちのぼって燃えて見えないか。Works で星座線が東京から4方向に伸びるか。
  - `?earth=off`。
  - コンソールに `[stage]` のエラーがないか。
- [ ] **Step 7: コミット** — `"WebGPU 版の形 3・5 を夜の地球と夜の街にし、火を灯に抑える"`

---

### Task 6: 見せ場と、本文との連動

**Files:**
- Modify: `src/lib/stage/flares.ts`（3 と 5 の各5種類）、`src/lib/stage/gimmicks.ts:52-57`（`PART_COLORS`）、`gimmicks.ts:469-557`（`partAt` / kindle）

**Interfaces:**
- Consumes: `arcPoint`, `ARC_TIPS`, `cityPoint`, `towerTop`, `swayAngle`, `WORKS_ARC_COLORS`
- Produces: `PART_COLORS: Record<number, Vec3[]>`。2 と 4 は今の1色を部分の数（3 / 4）だけ並べる。3 は `WORKS_ARC_COLORS`、5 は `#ff8a3d` を 5 つ並べる。参照は `PART_COLORS[shape][k]`。

- [ ] **Step 1: PART_COLORS を部分ごとにし、参照箇所を直す。`partAt(5, k)` は `towerTop(k)` を返す**（点火で火が駆け下りる経路は `cityPoint` のまま）
- [ ] **Step 2: 見せ場を作り直す**（名前・色。中身は spec 5.3 の目安で）
  - 地球（色は菫・桃・金）:
    - 「大気に入る流れ星」`#c9b8ff`: 線分の熱源。縁をかすめる。
    - 「北の縁のオーロラ」`#b07cff`: `shell` を薄く。
    - 「東京から広がる灯」`#ffd58a`: 東京から `shell` を広げる。
    - 「地球を巡る衛星」`#e0d4ff`: 半径 `EARTH_R * 1.3` を周回する。
    - 「弧の先からこぼれる光」は `WORKS_ARC_COLORS` から選ぶ。
  - 街（色は紅紫・金・白）:
    - 「街の上の花火」`#ff3fb4`
    - 「大通りを駆け下りる光の列」`#ffd58a`: `cityPoint(p)` に沿う。
    - 「5つの塔が順に灯る」`#ff8a3d`: `towerTop`。
    - 「塔からのサーチライト」`#f4f1ff`: 線分の熱源。上向き。
    - 「大通りからのネオンの波紋」`#ff5ac8`
  - どれも `heat` は 1.6 以下にし、派手さは `spawn` / `shell` で出す。
  - 画面全体に散るものは `randomSidePoint` を使う。
- [ ] **Step 3: 確かめる**
  - `pnpm build`。
  - `/?flare` で Works と Process にとどまり、`<html data-flare>` の `3.0`〜`3.4`、`5.0`〜`5.4` を一通り見る。
  - Works の分類と Process の工程に、マウスを乗せてクリックする。分類ごとに4色が出るか、工程では火が大通りを駆け下りてから塔で弾けるか。
- [ ] **Step 4: コミット** — `"地球と街の見せ場と、本文との連動を作り直す"`

---

### Task 7: Works・Process の本文の見せ方

**Files:**
- Modify: `src/pages/index.astro`（Works のマークアップと `<style>` の `.work*`、Process の `.flow*`）

**Interfaces:**
- Consumes: `WORKS_ARC_COLORS`（フロントマターで import）

- [ ] **Step 1: Works**
  - `chapter__body--wide` を外す。
  - `.work__list` の `minmax(min(100%, 320px), 1fr)` を、通常の列幅で1〜2列になる値にする（目安 `280px`）。
  - `.work__title` の前に、`style={`--mark: ${WORKS_ARC_COLORS[i]}`}` を持つ小さな光の点（`::before`。直径 7px、`background: var(--mark)`、`box-shadow: 0 0 10px var(--mark)`）を付ける。
  - `.work:hover` と、既存のタッチ端末で「画面の中央に来た」ときに付くクラス（gimmicks / ui-chrome を確認する）で、点の `opacity` と `transform: scale()` を上げる。
- [ ] **Step 2: Process**
  - `.flow::after` の背景を `linear-gradient(#f4f1ff, var(--gold) 45%, var(--ember))` にする。
  - `.flow__step::before` を角丸 2px の四角（11×11）にする。`.is-reached` で背景を `#ffc778` にし、`box-shadow` で灯す。
  - 番号・見出し・本文の組みは変えない。
- [ ] **Step 3: 確かめる**
  - `pnpm build`。
  - 横長: Works の本文の右に地球が見え、文字にかからない。
  - スマホ幅（390px）: 1列で崩れない。
  - 小さな文字の色が `--gold` / `--smoke` のまま。
- [ ] **Step 4: コミット** — `"Works と Process の本文の見せ方を地球と街に合わせる"`

---

### Task 8: 仕上げの確認と CLAUDE.md

**Files:**
- Modify: `CLAUDE.md`（形の説明、`MOODS` の性格、見せ場、星座線、`SPIN`、`geo.ts` / `earth.ts`、`pnpm gen:earth`、編集ガイドの表）、`scene.ts` の `LAYOUT_*` の微調整

- [ ] **Step 1: Review Focus の5項目を、両レンダラー × 横長・縦長で確かめる**
  - 動きを減らす設定は、DevTools の Rendering で `prefers-reduced-motion: reduce` をエミュレートする。
  - 補間の途中は、各セクションの境目をゆっくりスクロールして見る。
  - 必要なら `LAYOUT_*` の値を詰める。
- [ ] **Step 2: CLAUDE.md を更新する**
  - 「4つの星団」「降りる道と5つの灯」「菫の星雲」「紅紫の火の滝」と、星座線の説明を書き換える。
  - 形の定義の箇所に `geo.ts` の存在を足す（「寸法は geo.ts が単一ソース」）。
  - コマンドに `pnpm gen:earth` を足す。
- [ ] **Step 3: `pnpm build` が通る**
- [ ] **Step 4: コミット** — `"地球と街の形に合わせて CLAUDE.md を更新し、配置を調整する"`
