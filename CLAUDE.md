# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## コマンド

```sh
pnpm dev        # 開発サーバー起動 (http://localhost:4321)
pnpm build      # 静的ファイルを dist/ に出力
pnpm preview    # ビルド結果をローカルプレビュー
pnpm gen:images # OGP・ロゴ・アイコンを再生成（先に pnpm build。手元の Google Chrome で本物のステージを撮る）
pnpm subset:fonts # フォントのサブセットを作り直す（--apply で反映。要ネットワーク。--check で足りない漢字だけを調べる）
pnpm gen:earth  # design/earth/ の Earth at Night の画像 → 網の地球の表 public/stage/earth-mesh.bin を再生成（--check で検証のみ）
pnpm gen:globes # design/moon/・design/earth/ の画像 → 旅の月と地球 public/stage/moon.webp / earth.webp を再生成
```

- パッケージマネージャは **pnpm**（`pnpm-lock.yaml` / `pnpm-workspace.yaml` で管理）。
- テストランナー・リンタの設定はない。変更の妥当性チェックは実質 `pnpm build` が通るかどうか。型は `tsconfig.json` が `astro/tsconfigs/strict` を継承して厳格。
- **Node バージョン**: pnpm CLI は Node ≥22.13（LTS）が必要。この環境のシェルは既定で nvm LTS（≥22.13）が有効なため、`pnpm` をそのまま実行してよい（`nvm use --lts` を毎回挟む必要はない）。万一古い Node に落ちて起動エラーになった場合のみ `nvm use --lts` するか、最終手段として `node_modules/.bin/astro dev|build|preview` を直接叩く。

## アーキテクチャ概要

Astro 6 製の静的コーポレートサイト（受託開発会社 Promethix LLC）。ルーティングはファイルベースだが、**実体は単一ページ構成**で、全コンテンツが `src/pages/index.astro` に集約された1枚もののランディングページ。外部 API・CMS 連携はなし。

**データ駆動パターン**: `index.astro` のフロントマター（`---` ブロック）で配列（`strengths` / `services` / `works` / `flowSteps` / `plans` / `processNotes` / `overview` / `techStack` / `faqs`）を定義し、テンプレート側で `.map()` してセクションを描画する。コピーや実績を増減するときは、HTML を直接いじるのではなく **これらの配列を編集する**のが基本。

**共有データの単一ソース**: 会社情報（社名・メール・代表者・設立・所在地）とグローバルナビは **`src/data/site.ts`** に集約されており、`Header.astro` / `Footer.astro` / `Base.astro` / `index.astro`（本文・JSON-LD）がすべてここを参照する。社名変更・移転・メール変更・ナビ項目の増減は **このファイルだけを編集すればよい**（表示用の1行表記は `companyFullName` / `addressLine` が組み立てる）。「チームでの活動年数」も同じファイルの `milestones`（起点の年月）に集約し、表示する年数は `yearsSince()` が算出する。

**セクションとアンカーナビの同期**: `index.astro` の各 `<section>` は `id`（`hero` / `about` / `services` / `works` / `tech` / `process` / `faq` / `company` / `contact`）を持ち、`src/data/site.ts` の `siteNav` 配列がその `#id` にリンクする（Header / Footer が同じ配列を共有）。セクションを追加・改名したら `siteNav` を更新し、背面の火の核の形を決める `data-ember` も付ける（`scroll-margin-top` は global.css で設定済みなのでヘッダー被りは自動回避）。

**レイアウト**: `src/layouts/Base.astro` が全ページ共通の HTML シェル（`<head>`・フォント読み込み・スキップリンク・`Header`/`<slot />`/`Footer`）。Props は `title` / `description?` / `ogImage?` / `jsonLd?` / `noindex?` を受け取る。

**SEO / 構造化データ**: `Base.astro` の `<head>` で robots meta・canonical・OGP（`og:image` は `/og.jpg` をデフォルトに `Astro.site` で絶対URL化）・Twitter Card（`summary_large_image`）・JSON-LD を出力する。JSON-LD は **`index.astro` のフロントマターで `jsonLd`（schema.org の `@graph`: Organization+ProfessionalService / WebSite / FAQPage）を組み立て**、`<Base jsonLd={jsonLd}>` で渡す。会社情報は `src/data/site.ts` の `company`、ドメインは `Astro.site`（= `astro.config.mjs` の `site`）から取るため、表示・メタ・構造化データが食い違わない。FAQPage は `faqs` 配列から自動生成される（本文と構造化データの単一ソース）。サイトマップは `@astrojs/sitemap`（`astro.config.mjs` の `integrations`）が `sitemap-index.xml` を自動生成し、`public/robots.txt` から参照している。OGP・ロゴ・アイコン（`public/og.jpg` / `logo.png` / `favicon.svg` / `favicon.ico` / `apple-touch-icon.png`）の元データと再生成手順は `design/` にある（`pnpm gen:images`）。

**パスエイリアス**: `@/*` → `src/*`（`tsconfig.json`）。

## スタイリング

コンセプトは **「夜の航海」**。月夜の海（Hero）から月へ昇り、月をかすめて飛び、昇る地球へ向かい、街の灯のともる夜の側から大気圏へ突入し、雲海を抜けて、最後の章（Contact）の夜明けの海へ降りる、ひと続きの旅。海は最初と最後だけに置き、降りてくる流れを見せる。船の灯が、社名の由来であるプロメテウス（人に火を渡した神）の火にあたる。主役は背面の WebGPU / WebGL2 ステージで、DOM 側は箱・丸タグ・英字ラベルを使わない静かな組版に徹する。**火の色 `--ember` は灯（リンクの下線・通り過ぎた工程・ホバー）と、大気圏突入の炎にだけ使う**。

- **旅の仕組み**（`src/lib/stage/journey.ts`）: 各 section の `data-journey`（0 Hero 〜 7 Contact）とスクロール位置から「旅の位置」v を求め（`journeyKeys()` / `journeyAt()`）、`WIDE` / `TALL` / `COMMON_TRACKS` の折れ線を補間して、月・地球・雲・水平線・帆船の配置を決める（`poseAt()`）。Hero に `data-voyage` があるページだけで動く。**構図や見せ場のタイミングを変えるときは、この折れ線だけを直す**。
  - 月と地球は画面上の円に球の法線を立てて描く（半径を画面の高さより大きくすると地平線になる）。画像は NASA のパブリックドメインの地図から `pnpm gen:globes` で焼く（出典は `design/moon/README.md`）。雲海は半分の解像度のレイマーチ（ノイズは `makeNoise()` が読み込み後に作る）。
  - シェーダーは WGSL で1つだけ書き、`toGlsl()` で GLSL に直して両方のレンダラー（`journey-gpu.ts` / `journey-gl.ts`）が使う。`CLOUD_CORE` / `GLOBE_CORE` では、変数の型を必ず書く・`select` と行列を使わない・uniform は `J_名前` で読む、を守る。
  - 章のあいだの `[data-interlude]`（moon / entry / clouds）は文字のない区間で、景色だけを見せる。画面に出ている帯（`FrameState.gap`）では `readable()` の抑えを外す。高さは global.css の `.interlude`。
  - 帆船の横位置は `scene.ts` の `BOAT_WIDE` / `BOAT_TALL`、絵は `seaside.ts` の `voyager`。海の粒と帆船は WebGPU 版だけ。
- Contact 以外の章は `data-ember={SHAPES.dust}`（不透明度 0 = 核を描かない）で、核も仕掛けの熱源もない間は流体と形の粒の計算ごと休ませる。海の出来事（`seaside.ts`）は海が見えている間だけ起きる。下の `src/lib/stage/` の説明にある形 0〜5 と `data-ember-part` は、トップページでは現在使っていない（コードは残してある）。
- **章ごとに組み方を変える**: Hero＝縦書きの見出し / About＝大きな一文と、数字を文章に組み込んだ実績 / Services＝1つずつ右へずらす / Works＝代表2件（`featured`）＋分類ごとの一覧 / Tech＝技術名そのものを大きく組み、右を空けてマスコットを出す（`mascotTo`）/ Process＝横一本の航路。同じ形のカードを並べない。

| 用途 | 書体 | CSS 変数 |
|---|---|---|
| 見出し・数字・技術名・社名 | Zen Old Mincho（明朝） | `--font-display` |
| 本文・ボタン・nav | Zen Kaku Gothic New | `--font-body`（`--font-ui` も同じ） |

- フォントは **`public/fonts.css` ＋ `public/fonts/`（4ファイル・約410KB）で自己ホスト**。`astro:fonts` は使っていない（Google Fonts から取得するため、外向き通信のない環境でビルドできない）。サブセットは「サイトに出現する文字を含むものだけ」に絞ってあるので、**本文に新しい漢字を追加したらサブセットを作り直す**こと（`pnpm subset:fonts` で確認、`python3 scripts/subset-fonts.py --apply` で反映）。足りない漢字がないかは `python3 scripts/subset-fonts.py --check`（通信しない）で分かる。画面に文字を出すファイルを増やしたら、スクリプトの `SOURCES`（ファイルの一部だけなら `SNIPPETS`）に足す。スクリプトは Google Fonts CSS API の `text=` で書体×ウェイトごとに1ファイル取得する。
- `src/styles/global.css` の `:root` にトークンを集約。色は `--night` / `--night-deep` / `--indigo` / `--ember` / `--gold` / `--ash` / `--smoke` / `--smoke-dim`、罫線は `--rule` / `--rule-soft` / `--rule-ember`。DOM の背景色は **WebGPU も WebGL2 も使えないときのフォールバック**（描画に成功すると `<html>` に `has-ember` が付き、body の背景が透明になる）。
- **夜の地の上の小さな文字にアクセント色を使うときは `--gold`**（12.9:1）。`--ember` は線・発光・大きな面に使う。
- 共通クラス: `.container` / `.sec`（`__title` / `__head`）/ `.split`（左に章題・右に本文）/ `.rows`（題と説明の表）/ `.link` / `.btn` / `.lead` / `.sr-only` / `.ignite`。
- 連番・英大文字の eyebrow・英語の章ラベルは使わない。
- 行長は `ch` ではなく `em` で指定する（`ch` はラテン「0」の字幅基準で、和文だと想定の半分程度の幅になる）。

**クライアントサイドの挙動は3つのモジュールに分離**:

- **`src/lib/stage/`** — ページ全体の背面に固定する火のステージ（`Base.astro` の `<canvas class="ember-stage" data-ember-canvas>`）。three.js は使わず、**WebGPU を優先し、使えなければ自前の WebGL2 版で描く**（`?stage=webgl2` で WebGL2 版を強制できる。どちらで描いているかは `<html data-stage>`）。`Base.astro` から **動的 import で初回描画後に読み込み**、使う方のレンダラーだけを取りに行く。
  - `scene.ts` — 共通の駆動部（`initStage()`）。スクロール位置から形の番号・配置・空の色を求め、入力（ポインタ・クリック）・点火・フレーム制御・品質の自動調整を受け持って、毎フレーム `FrameState` をレンダラーに渡す。画面上の配置（位置・大きさ・不透明度）は `LAYOUT_WIDE` / `LAYOUT_TALL`（縦長画面用）、空の色は `SKY`、火の色は `FIRE`。
  - `webgpu.ts` + `fluid.ts` — **3D 格子の流体シミュレーション（PC 約18万セル / スマホ幅 約4.7万セル）と約24万粒（スマホ幅9万粒）を、すべてコンピュートシェーダーで毎フレーム解く**。
    - `fluid.ts` は速度と温度を持つ格子を、移流（RK2 のセミラグランジュ法）→ 熱源（ノイズでちらつかせる）→ 冷却（線形＋4乗）→ 浮力 → 渦の閉じ込め → 圧力投影（Jacobi）の順に進める。係数は `PHYS`、格子の範囲と解像度は `gridFor()`。格子はワールド座標に固定してあり、形が移動すると炎はその場に残って消える。
    - 6割の「形の粒」は形の目標点へばねで引かれつつ流れに揺らされ、熱い粒は自分のいるセルに熱を積む（原子加算。流体の熱源）。4割の「炎の粒」は形の表面から生まれ、流体の速度に乗って流れ、その場所の温度で光って消える。
    - 温度の場は 3D テクスチャに書き出し、レイマーチで炎の体として描く（明るさは `webgpu.ts` の `VOLUME`）。
    - **シーンごとに火の性格が変わる**（`webgpu.ts` の `MOODS`。形の番号順に、浮力・冷却・渦・ちらつき・渦巻き・外への流れ・風・減衰・縁の色・瞬き・寿命・明るさを持ち、スクロールで隣どうしを補間する）: 燃える球体＝中心から噴き出す太陽のコロナ / 輪と芯＝輪の軸を巡る金の渦 / 3つの火＝ねじれ昇る深紅の炎 / 網の地球＝炎を抑え、白い光の網と点の大陸で見せる（形の粒は熱をほとんど出さない。`HEAT_MUL`。炎の粒は短く淡い青）/ 軌道＝周回する青緑の炎 / 夜の街＝炎を抑え、紅紫のネオンと窓の灯を見せる / 火の粉＝風に流れて瞬く黄緑の蛍火 / フィナーレ＝炎は静かに冷まし、粒を銀に瞬かせる。縁の色はシーンどうしで色相が被らないようにしてある。
    - **ときどき起こる見せ場**（`flares.ts`）: 形が落ち着いているときに 4〜7 秒に1回、各シーン5種類（計40種類）から直前と違うものを選び、流体へ「動く熱源」を足す（噴き出し・弧・衝撃波の殻・収縮から爆発・渦・彗星・鼓動など）。見せ場で生まれた炎の粒・付近の炎の体・夜空の閃光は見せ場の色に染まり、その間はブルームも強まる。全体の派手さは `DRAMA`。画面全体に散る見せ場は、文字の上に強い光が乗らないよう本文の列より右を起点にする（`randomSidePoint`）。調整は URL に `?flare` を付けると 1〜2 秒おきに起き、起きている間は `<html data-flare>` に「形の番号.種類の番号」が出る。動きを減らす設定では起きない。
    - **動く熱源は uniform に6つ並ぶ**（`webgpu.ts` の `U.ev`。書式・数・書き込み関数は **`events.ts`**（`EV_STRIDE` / `USER_SLOTS` / `EV_TOTAL` / `writeSource`）にまとめてあり、WGSL 側は定数 `EV_COUNT`。シェーダーの熱源ループは「燃えている最後の熱源まで」（`world.x`）で打ち切る。1つ 20 float: 位置と半径 / 速度と熱 / 外向き・殻・浮力・強さ / 色と割合 / 渦・粒を生む割合・夜空の閃光・線分の長さ）。0 番が見せ場（`flares.ts`）、1〜5 番が手で遊ぶ仕掛け（`gimmicks.ts`。空きが無いときは古いものを奪う）。線分の長さが 0 より大きいと、熱源は速度の向きに伸びた線分になる（`evAxis` / `evDelta`。流星・夜空に描く線・花火の打ち上げ）。熱源から生まれた炎の粒は `born = 10 + 番号` の印を持ち、その熱源の色で光る。熱を上げすぎると炎の体（レイマーチ）が白く飛んで見出しを覆うので、派手さは「色のついた火の粉の殻」（`spawn` と `shell`）で出す。
    - **遊べる仕掛け**（`gimmicks.ts`。WebGPU 版のみ・動きを減らす設定では無効）: 火の核を長押しすると火を受け取り（漂う火の粉とフィナーレの間は核がないので受け取れない。核の上にいる間は `<html data-core-hint>` が付くが、カーソルに文言は出さない。持っている間は `<html data-torch>` でカーソルに運び先を出す）、`[data-torch-target]`（Contact のコピーボタンとメールボタン）まで運ぶと火が飛んでボタンに `.is-lit` が付く（Esc で手放す）/ 核以外を長押しすると火を吸い込んで溜め、離すと弾ける / すばやく5回クリックすると9秒間の花火 / 25秒操作がないと熾火に眠り、操作すると燃え直す。さらに: 文字のない場所をマウスでドラッグすると夜空に金の火で線を描く（描いている間と核をつかんでいる間は `<html data-no-select>` で文字選択を止める）/ 火の核をドラッグでつかんで投げると、ばねで元の位置へ戻る（`coreOffset`）/ ダブルクリックで流星群 / マウスを左右にすばやく振るとつむじ風 / タブを5秒以上離れて戻ると核が燃え直して「おかえりなさい」/ Hero の見出しをクリックすると一字ずつ点火し直し、核も燃え直す（`motion.ts` が `ember:reignite` を出す）。**本文と火の核の連動**: `data-ember-part`（番号）を持つ項目（サービス・実績の分類・技術の分類・開発の工程）にマウスを乗せると（タッチ端末では画面の中央に来ると）、その番号に対応する形の部分が燃え（`focus`）、クリックするとそこから弾ける（`kindle`。工程は大通りを火が駆け下りてから、軌道は一周してから、実績は東京から弧を伝ってから弾ける）。部分の位置は `partAt()`（`flares.ts` の `trioCenter` / `clusterCenter` / `pathPoint` などを共有。地球では弧の先 `routePoint(k, 1, time)`（地球が回るので時刻で動く）、街では塔の上 `towerTop()`）、色は `PART_COLORS`（形ごとに部分ごとの色を持つ。地球の4色は Works の印と同じ `WORKS_ARC_COLORS`）。知らせは `Base.astro` の `[data-stage-toast]`（`role="status"`）に出す。
    - **環境から来る値**（`scene.ts` → `FrameState`）: スクロールの速さ → 縦の風（`wind`）/ ページの最後まで読む → 日の出（`sunrise`。`[data-sunrise]` があるページだけ。空全体が夜明けの色に移り、フッターの上端の罫線を地平線（`horizon`。画面に出ているフッターの割合）にして、本文の列と火の核のあいだから海の向こうに太陽が昇る。地平より下は暗い海にしてフッターの文字を読みやすくし、炎の粒も地平より下は隠す。空が明るくなると `<html data-dawn>` が付き、地平線のすぐ上の住所（`.contact__address`）を濃い色に切り替える。太陽の位置は `scene.ts` の `SUN`（空の式と仕掛けが共有）。WebGPU 版では、太陽のまわりを火の粉の光環が巡る（`gimmicks.ts` の `sunrise`。横長の画面だけ。日の出の間は見せ場を止める）。フィナーレの星・流れ星・花火は夜明けとともに消え、日の出の空はそのまま見せる。空の式 `sunrise()` は WGSL と GLSL の2箇所。太陽の円盤は横長の画面だけ）/ Works で形が落ち着く → 4本の弧の先に1つずつ星が灯って瞬く（`constellation`。`webgpu.ts` の `LINES_WGSL`。色は弧ごとの4色。地球と一緒に回り、裏に回ると消える。線は引かない）。
    - ポインタの動きは流体をかき混ぜ、クリックは中心から外への衝撃と一瞬の燃え上がりになる（WebGPU 版では長押しと見分けるため、離したときに出す）。
    - 粒を増やしたぶん1粒を小さく淡くして、全体の明るさを WebGL2 版に揃えている（`density`）。
    - WGSL では `target` などが予約語で、ストレージへのポインタは関数の引数に渡せない。シェーダーのエラーはコンソールに `[stage]` 付きで出て、WebGL2 版に切り替わる。
  - `world.ts` — **火の核のまわりの「世界」（空・海・太陽）を独立した粒で描く（WebGPU 版だけ）**。`webgpu.ts` から呼ばれ、uniform は自前の `World`（binding 1）。
    - 空の粒（PC 7万 / スマホ幅 2.6万）: 星屑・明るい星・天の川の星雲。カールノイズの流れで漂い、スクロールで視差、ポインタでよける。日の出で星は薄れ、星雲は朝焼けの色になる。
    - 海の粒: **フッターが海**。奥から手前へ寄せる波（`waves()`。向きの違う3つのうねりで、水面の奥行き z に沿って進むので峰は横に走り、地平に近いほど詰まる）の水面に粒を並べる。ポインタの航跡だけは高さの場（波動方程式。格子 224×64 / スマホ 128×48）で広げる。夜は火の核、朝は太陽の光の道がきらめく。手前（フッターの文字の帯）は淡くしてある。
    - フィナーレ: 最後の形（Contact）で、流れ星（右上から左下へ。本文の列にかからない位置から）と、これまでのシーンの色の花火がときどき上がり、空の星も強く瞬く（状態を持たず乱数と時刻から算出）。
    - 太陽の粒: 日の出の円盤・光条・光環（状態を持たず乱数と時刻から算出）。空の式の円盤と光はこのために控えめにしてある。
    - 地平線（`FrameState.horizon`）は **画面に出ているフッターの割合**（`scene.ts` が毎フレーム求める。出ていなければ 0）。海・空の式の海の地色・粒を海に沈める処理（両レンダラー）がこれを使う。
  - `seaside.ts` — **海辺でときどき起こる出来事（WebGPU 版だけ。フッターの海が見えている間）**。豪華客船が水平線を横切る / 魚が跳ねる / イルカ / クジラ（潮吹きと尾びれ）/ ヨット / 天灯 / カモメ（夜明け）/ 熱気球（夜明け）/ 右下の岩に座って太陽を眺める麦わら帽子の女の子（夜明け・横長の画面で右の余白が 128px 以上あるときだけ）。絵は Canvas 2D に描いた図形を粒に分解したもの（`SPRITES`。図形の部品と分解する `rasterize()` は `sprites.ts` にあり、`mascots.ts` と共有）、水しぶき・潮・天灯・カモメは乱数と時刻から算出。重みと条件は `MAKERS`。同時に3つまで、4〜10 秒おき。魚やイルカが着水すると `world.splash()` で海に波紋を立てる。調整は URL に `?sea`（1.5〜3 秒おき）/ `?sea=fish` のように名前を付けるとそればかり起き、`<html data-sea-event>` に名前が出る。動きを減らす設定では起きない。
  - `mascots.ts` — **Tech の技術タグに触れると、その技術のマスコット / ロゴの形が光の粒で組み上がる（WebGPU 版だけ・マウスのときだけ・横長の画面だけ・動きを減らす設定では出ない）**。`[data-mascot]`（言語とフレームワークのタグ）に触れると `scene.ts` が `FrameState.mascot`（形の名前）と `mascotFrom`（タグの中心）を書き、粒がタグから火の色で弧を描いて飛んで、火の核の中心（`glowAt`）で形に組み上がる。2.4 秒たつかタグから離れると火の粉になって立ちのぼり消える。出ている間は核を少し暗くする（`scene.ts` の `mascotDim`）。「各種フレームワーク対応可能」はフレームワークの形を小さく 0.9 秒おきに次々と出す。形は Canvas 2D で描き起こしたシルエット（`MASCOT_SPRITES`。公式の画像は使わない）で、動きは状態を持たない頂点シェーダーがスロットの値から算出する。Go の Gopher は CC BY 4.0（Renee French）なので、Tech の章の下にクレジットを出している。タグの表示名 → 形の名前は **`src/lib/mascot-keys.ts`**（`MASCOT_OF`。タグを増やしたらここと `MASCOT_SPRITES` に足す）。調整は URL に `?mascot=go` のように名前を付けると、その形が組み上がったまま残る。
  - `webgl2.ts` — フォールバック。**約2万粒**の位置を状態を持たない頂点シェーダーで乱数シードから算出する（炎の粒の挙動はなく、形の補間だけ）。
  - **文字を読みやすくする合成**: 最後の合成で、本文の列（横長の画面では左寄り、縦長では全幅）の背面を少し暗くし、強い光を押さえる（`readable()`。WGSL と GLSL の2箇所）。見せ場や炎が見出しに重なっても読めるようにするため。さらに Hero と Contact 以外の章では、`FrameState.bodyMask`（右端と効き。Tech だけは右を空けて月と雲を見せる）の範囲の輝度を 0.07 以下に抑え、強く抑えたところは青い影の色へ寄せる。文字のない区間（`FrameState.gap`）では抑えない。本文色 `--smoke` がどんな炎の上でも 4.5:1 を保つ値なので、上げるときは文字色とあわせて見直す。効きは形ごとの `BODY_MASK`。
  - どちらも1枚のキャンバスに、スクロール位置で夜→暁へ色が移る空（全画面の三角形）・星・火の核・ブルーム（ミップチェーン。係数は `webgl2.ts` の `BLOOM` を両方で共有）を描き、リニアの半精度バッファから sRGB に戻して出力する。**形の定義 `shape()` は GLSL（webgl2.ts）と WGSL（webgpu.ts）の2箇所にある同じ数式**なので、変えるときは両方そろえる。ただし形 3（網の地球）と 5（夜の街）は **`geo.ts` が単一ソース**で、寸法・数式を TS 関数（見せ場・仕掛け・線が使う）と GLSL / WGSL 文字列（`GEO_*` / `SHAPES_*`）の3つ並べて持つ。地球は NASA の Earth at Night（パブリックドメイン。出典は `design/earth/README.md`）から `pnpm gen:earth` で作った表 `public/stage/earth-mesh.bin`（ジオデシック球の頂点 642（0 番が東京）・辺 1920 と、フィボナッチ球で等間隔に並べた陸の点 5630。東京が正面を向くよう回してある）を `earth.ts` が読み込み、届くまで（または `?earth=off`）は回る淡い球で代用する。地球は形の中で自転する（`geo.ts` の `spinAngle()`。東京を正面に 12.8 秒とどめてから1周。地軸は `EARTH_TILT` だけ傾ける）。地球と街とフィナーレでは核の回転を止める（`scene.ts` の `SPIN`。回転は状態として持ち、止める形へ移るあいだは近いほうの1周の切れ目へ少しずつ戻すので跳ねない）。粒は形ごとの色（`gTint`）を持てる。
  - **各 section の `data-ember`（形の番号）に従ってスクロールで8つの形を補間する**。番号の定義は `src/lib/ember-shapes.ts`（ステージ本体を読まずにフロントマターから参照するため別ファイル）: 0 燃える球体（Hero）/ 1 輪と芯（About）/ 2 3つの火（Services＝サービス3つ）/ 3 網の地球（Works＝実績4分類。ジオデシック球の白い点と線に、等間隔の点で描いた大陸。陸の上の網は明るく、海の上は淡い。走査線が上から下へ通る。東京から地表を離れて伸びる4本の弧を光が駆け、先で波紋が広がる。弧の先は実在の都市を指さない）/ 4 4本の軌道（Tech＝4分類）/ 5 夜の街（Process＝5工程。斜めに見下ろす街区と大通りを走る車の光、5本の塔）/ 6 漂う火の粉（FAQ・会社概要。同じ番号を続けると形を保つ）/ 7 フィナーレ（Contact。火の核は消え、0〜5 の形が小さくなって夜空に散らばる。形は目立たない淡い銀青で、形ごとに周期の違う出入りをして、いつも2〜3個だけが「よく見たら見える」くらいに浮かぶ。残りの粒は色とりどりの小粒の星（`FINALE_JEWELS`）として瞬く。`finale()` が `baseShape()` を小さく呼ぶ。座標はワールド座標そのままで、`scene.ts` の配置は中心・倍率 1、回転はほどいて止める。並びは横長＝本文の列より右、縦長＝画面上端の帯（流れ星も縦長では上端の帯の中だけを短く流れる）。フィナーレには核がないので見せ場は起きず、核を長押しして火を受け取る仕掛けも使えない）。**形の数を中身の数に合わせている**ので、サービスや工程の数を変えたら `shape()` も合わせる。ポインタで粒が逃げ、クリックで火の粉が散る。読み込み直後は画面下の一点から 2.6 秒で燃え広がる（Hero 見出しの点火と重なるよう調整済み）。`prefers-reduced-motion` では時間を止め、ループも回さず、変化があったときだけ1枚描く（WebGPU 版は流体を止め、炎を出さずに形の粒を目標点に置くだけ）。どちらも使えなければ `null` を返して何も描かない。
  - **負荷の設計**: 描画解像度は CSS ピクセル等倍が上限（高精細ディスプレイでも DPR を掛けない。ぼけた光なので見た目は変わらず、塗る画素が DPR² 倍になるだけ）。ブルームはさらに半分の解像度。フレーム時間の移動平均を見て `QUALITY` の段階（解像度の倍率・描く粒の割合）を自動で上げ下げする。放置しても落とさず常に 60fps 上限（止まって見えないように）。見えない粒は頂点シェーダーで画面外へ捨てる。section の位置はリサイズ時と `ResizeObserver` でだけ測り、スクロール中はレイアウトを読まない。
  - **背面のキャンバスは毎フレーム描き変わるので、その上に `backdrop-filter` を置かない**（置いた範囲が毎フレームぼかし直しになる）。半透明の塗りで代用する。同じ理由で、演出のアニメーションは `opacity` / `transform`（と色）だけで作り、`filter: blur` や `text-shadow` は動かさない。
- **`src/lib/env.ts`** — 3つのモジュールが共有する部品（`reducedMotion()` / `canHover()` / `clamp01()` / `onScrollFrame()`）。**スクロール連動の処理は `onScrollFrame()` に登録する**（scroll/resize を1つのリスナーと rAF にまとめ、1フレーム1回に間引く）。
- **`src/lib/motion.ts`** — DOM の演出。`.ignite`（一字ずつ火がつく見出し。`src/components/Ignite.astro` が文字を分割し、読み上げ用の全文を `.sr-only` で別に出す）の点火、`[data-glow]`（ポインタに追従する火影）、`[data-flow]`（工程リストの導火線。スクロール量を `--p` に書き込み、火が届いた工程に `.is-reached`）、ヘッダーの自動表示/非表示（`data-scrolled` / `data-hidden`）。
- **`src/lib/ui-chrome.ts`** — `[data-reveal]` の出現（フェードアップ）/ カスタムカーソルとマグネットボタン / スクロール進捗と nav の現在地 / 経過年数（`[data-years-since]`）の再計算 / カウントアップ / メールのコピー。**必要な `data-*` 属性はこのファイル先頭のコメントに一覧がある**。要素が無い機能は黙ってスキップする。

- **`src/lib/sparks.ts`** — DOM の小さな火の粉（Web Animations API で transform / opacity だけ。動きを減らす設定では出さない）。見出し・ボタンにマウスを乗せるとポインタの位置から立ちのぼる（マウスのときだけ）/ メールのコピーに成功するとボタンから弾ける（`ember:copied`）/ カウントアップが終わると数字から散る（`ember:counted`。どちらも `ui-chrome.ts` が出す）/ FAQ の質問を開くと印から舞う（`toggle` を捕捉フェーズで受ける）。
- **小さな仕掛け（CSS）**: 文字を選択すると火の色になる（global.css の `::selection`）/ ヘッダーのロゴにマウスを乗せ続けると、印の上に小さな炎が灯る（`Brand.astro` の `.brand__mark::after`）。
- **`src/lib/console-ember.ts`** — 開発者ツールのコンソールに出す炎の ASCII アートと挨拶。

**404 ページ**（`src/pages/404.astro`）: Hero と同じ組み方（global.css の `.hero`）で、月の出ていない海に船の灯だけがある。画面のどこかを押すかキー入力をすると、水平線から赤い月が昇り、高くなるほど白くなる（section の `data-moonless`。`scene.ts` が `<html data-moon="below">` → `"up"` を付け、`poseAt()` の `rise` で位置を決める。昇りきるまでは `MOONRISE`）。動きを減らす設定では最初から月が出ていて、ステージが使えない環境では案内を出さない。トップ以外のページでは Header / Footer のナビが `/#about` のようにトップへ戻るリンクになる。

Hero の演出は「火の核の点火（0〜2.6秒）」「見出しの点火（0.5秒から一字ずつ）」「ヘッダー（0.9秒）」「リード・ボタン・数字（1.5秒）」が重なる前提で調整している。

## 編集ガイド

| 変更したい内容 | 対象 |
|---|---|
| Hero の見出し・数字 | `src/pages/index.astro`（Hero セクションの `.hero__title` 内の `<Ignite>` と `.stats` の `data-count`。2行目の `start` は1行目の文字数） |
| 強み（About の3項目） | `src/pages/index.astro` の `strengths` 配列 |
| サービス内容 | `src/pages/index.astro` の `services` 配列 |
| 開発実績（Works） | `src/pages/index.astro` の `works` 配列 |
| 開発の進め方（フロー） | `src/pages/index.astro` の `flowSteps` 配列 |
| 契約形態（Process） | `src/pages/index.astro` の `plans` 配列 |
| 料金・体制の補足カード | `src/pages/index.astro` の `processNotes` 配列（`body` は `set:html` で描画するため簡単な HTML 可。ただし埋め込んだタグには Astro のスコープ属性が付かないので、`.process-note p strong` のようなスコープ CSS は効かない） |
| 対応技術スタック（Tech） | `src/pages/index.astro` の `techStack` 配列 |
| よくある質問（FAQ） | `src/pages/index.astro` の `faqs` 配列（FAQPage 構造化データも同配列から生成） |
| 会社情報（社名・メール・代表者・設立・所在地） | **`src/data/site.ts` の `company`**（会社概要の表・Contact の住所・フッター・JSON-LD がすべてここから生成される） |
| 会社概要の行構成 | `src/pages/index.astro` の `overview` 配列（値は `src/data/site.ts` から取る） |
| 構造化データ（JSON-LD） | `src/pages/index.astro` の `jsonLd`（`Base.astro` が `<head>` に出力） |
| title / meta description | `src/pages/index.astro` の `<Base>` 呼び出し（`Base.astro` が先頭に社名を付けて「Promethix LLC | …」にする） |
| OGP / ロゴ / アイコン画像 | `design/icon.svg`（アイコンの元。満月を背にした帆船で、マストと帆が社名の「P」になっている）/ `design/logo.html` / `design/og.html`（OGP に重ねる文字）を編集し、`pnpm build` のあとに `pnpm gen:images`。OGP はビルド済みのトップページを Chrome で開いて、背面のステージごと撮る（スクロール位置は `scripts/generate-images.mjs` の `OG_SCROLL`）。`public/` の画像は直接編集しない |
| 背面の火の核（形・配置・空の色・粒の数） | `src/lib/stage/`（形は `webgpu.ts` と `webgl2.ts` の `shape()` を両方。地球と街は `geo.ts`、地球の点の表は `pnpm gen:earth`。配置は `scene.ts` の `LAYOUT_WIDE` / `LAYOUT_TALL`、空は `SKY`、粒の数は各レンダラーの `COUNT`）。セクションと形の対応は各 section の `data-ember`（番号は `src/lib/ember-shapes.ts`） |
| 技術タグのマスコット | `src/lib/mascot-keys.ts`（タグの表示名 → 形の名前）と `src/lib/stage/mascots.ts` の `MASCOT_SPRITES`（形） |
| フォント | `public/fonts.css`（実体は `public/fonts/`）。手順は `design/reference/README.md` |
| チームでの活動年数 | **`src/data/site.ts` の `milestones`**（起点の年月だけを持つ。`longestCareerSince`（メンバー最長のエンジニア歴）は現在は非表示で、値だけ残している。表示する「◯年」は SSR で `yearsSince()` が初期値を出し、ブラウザ側で `ui-chrome.ts` の `initElapsedYears()` が `[data-years-since]` を「今日」で計算し直すため、年が明けても再ビルド不要。`public/llms.txt` だけは静的なので「2017年から」のように起点年で書いてある） |
| グローバルナビ | **`src/data/site.ts` の `siteNav` 配列**（Header / Footer が共有） |
| フッターのレイアウト・コピーライト表記 | `src/components/Footer.astro`（社名・メールの値自体は `src/data/site.ts`） |
| 配色・タイポグラフィ | `src/styles/global.css`（`:root` 変数） |
| 旧デザイン（骨色）の元データ | `design/reference/`（現行デザインの参照元ではない） |
| LLM 向けサイト概要 | `public/llms.txt`（`index.astro` の各配列と内容が重複するため、サービス・技術スタック・強みを変えたら合わせて更新する） |

**Works（実績）掲載時の制約**: 守秘義務のため、プロジェクトのコードネーム・クライアント名・業界（ドメイン）は記載しない。掲載してよいのは「システム種別・機能・規模感・公開されている技術スタック」まで。

## デプロイ

`pnpm build` で `dist/` に静的ファイルを生成（`compressHTML: true`）。`astro.config.mjs` の `site` は本番ドメイン `'https://promethix-tokyo.com'` に設定済み（canonical / OGP 絶対URL / sitemap / JSON-LD の基準）。JSON-LD 側は `Astro.site` を参照するので、ドメインを変える場合は **`astro.config.mjs` の `site` と `public/robots.txt` の `Sitemap:` 行の2箇所**を更新すればよい。
