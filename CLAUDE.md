# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## コマンド

```sh
pnpm dev        # 開発サーバー起動 (http://localhost:4321)
pnpm build      # 静的ファイルを dist/ に出力
pnpm preview    # ビルド結果をローカルプレビュー
pnpm gen:images # OGP・ロゴ・アイコンを再生成（先に pnpm build。手元の Google Chrome で本物のステージを撮る）
pnpm gen:globes # design/moon/・design/earth/ の画像 → 旅の月と地球 public/stage/moon.webp / earth.webp を再生成
pnpm gen:stars  # design/stars/ の星表 → 星空の表 public/stage/stars.bin を再生成（--check で検証のみ）
pnpm gen:figures # design/depths/figures.mjs → 「海図の外」の石像・左手・子ども public/depths/figures.bin を再生成（要 Sculta。使い方は scripts/generate-figures.mjs の冒頭）
pnpm check:depths # 「海図の外」（404 の奥のゲーム）を最後まで自動で通し、行き止まりや矛盾がないかを調べる
pnpm check:karu # 『名を刈る夜』の大群版（/karu）を、いろいろな遊び方で最後まで自動で通す（--only=watch|styles|auto|away|early で分けて走らせられる）
pnpm subset:fonts --check # 足りない漢字がないかを調べる（通信しない）
pnpm subset:fonts --apply # フォントを作り直す（先に pnpm build。要ネットワーク・手元の Google Chrome）
```

- パッケージマネージャは **pnpm**（`pnpm-lock.yaml` / `pnpm-workspace.yaml` で管理）。
- テストランナー・リンタの設定はない。変更の妥当性チェックは実質 `pnpm build` が通るかどうか。型は `tsconfig.json` が `astro/tsconfigs/strict` を継承して厳格。
- **Node バージョン**: pnpm CLI は Node ≥22.13（LTS）が必要。この環境のシェルは既定で nvm LTS（≥22.13）が有効なため、`pnpm` をそのまま実行してよい（`nvm use --lts` を毎回挟む必要はない）。万一古い Node に落ちて起動エラーになった場合のみ `nvm use --lts` するか、最終手段として `node_modules/.bin/astro dev|build|preview` を直接叩く。

## アーキテクチャ概要

Astro 6 製の静的コーポレートサイト（受託開発会社 Promethix LLC）。ルーティングはファイルベースだが、**実体は単一ページ構成**で、全コンテンツが `src/pages/index.astro` に集約された1枚もののランディングページ。外部 API・CMS 連携はなし。

**データ駆動パターン**: `index.astro` のフロントマター（`---` ブロック）で配列（`strengths` / `services` / `works` / `flowSteps` / `plans` / `processNotes` / `overview` / `techStack` / `faqs`）を定義し、テンプレート側で `.map()` してセクションを描画する。コピーや実績を増減するときは、HTML を直接いじるのではなく **これらの配列を編集する**のが基本。

**共有データの単一ソース**: 会社情報（社名・メール・代表者・設立・所在地）とグローバルナビは **`src/data/site.ts`** に集約されており、`Header.astro` / `Footer.astro` / `Base.astro` / `index.astro`（本文・JSON-LD）がすべてここを参照する。社名変更・移転・メール変更・ナビ項目の増減は **このファイルだけを編集すればよい**（表示用の1行表記は `companyFullName` / `addressLine` が組み立てる）。「チームでの活動年数」も同じファイルの `milestones`（起点の年月）に集約し、表示する年数は `yearsSince()` が算出する。

**セクションとアンカーナビの同期**: `index.astro` の各 `<section>` は `id`（`hero` / `about` / `services` / `works` / `tech` / `process` / `faq` / `company` / `contact`）を持ち、`src/data/site.ts` の `siteNav` 配列がその `#id` にリンクする（Header / Footer が同じ配列を共有）。セクションを追加・改名したら `siteNav` を更新し、背面の旅の位置を決める `data-journey` も付ける（`scroll-margin-top` は global.css で設定済みなのでヘッダー被りは自動回避）。

**レイアウト**: `src/layouts/Base.astro` が全ページ共通の HTML シェル（`<head>`・フォント読み込み・スキップリンク・`Header`/`<slot />`/`Footer`）。Props は `title` / `description?` / `ogImage?` / `jsonLd?` / `noindex?` を受け取る。

**SEO / 構造化データ**: `Base.astro` の `<head>` で robots meta・canonical・OGP（`og:image` は `/og.jpg` をデフォルトに `Astro.site` で絶対URL化）・Twitter Card（`summary_large_image`）・JSON-LD を出力する。JSON-LD は **`index.astro` のフロントマターで `jsonLd`（schema.org の `@graph`: Organization+ProfessionalService / WebSite / FAQPage）を組み立て**、`<Base jsonLd={jsonLd}>` で渡す。会社情報は `src/data/site.ts` の `company`、ドメインは `Astro.site`（= `astro.config.mjs` の `site`）から取るため、表示・メタ・構造化データが食い違わない。FAQPage は `faqs` 配列から自動生成される（本文と構造化データの単一ソース）。サイトマップは `@astrojs/sitemap`（`astro.config.mjs` の `integrations`）が `sitemap-index.xml` を自動生成し、`public/robots.txt` から参照している。OGP・ロゴ・アイコン（`public/og.jpg` / `logo.png` / `favicon.svg` / `favicon.ico` / `apple-touch-icon.png`）の元データと再生成手順は `design/` にある（`pnpm gen:images`）。

**パスエイリアス**: `@/*` → `src/*`（`tsconfig.json`）。

## スタイリング

コンセプトは **「夜の航海」**。月夜の海（Hero）から月へ昇り、月をかすめて飛び、昇る地球へ向かい、街の灯のともる夜の側から大気圏へ突入し、雲海を抜けて海へ降り、東京の街明かりへ近づいて、最後の章（Contact）で日の出を迎える、ひと続きの旅。海は最初と最後だけに置き、降りてくる流れを見せる。**空は実在の一夜**で、会社を設立した2026年7月の満月の夜（29日 23時35分）から翌朝の日の出（4時47分）まで、東京湾から見える星空を実際の星表から描く。船の灯が、社名の由来であるプロメテウス（人に火を渡した神）の火にあたる。主役は背面の WebGPU / WebGL2 ステージで、DOM 側は箱・丸タグ・英字ラベルを使わない静かな組版に徹する。**火の色 `--ember` は灯（リンクの下線・通り過ぎた工程・ホバー）と、大気圏突入の炎にだけ使う**。

- **旅の仕組み**（`src/lib/stage/journey.ts`）: 各 section の `data-journey`（0 Hero 〜 7 Contact。会社概要は 6.4）とスクロール位置から「旅の位置」v を求め（`journeyKeys()` / `journeyAt()`）、`WIDE` / `TALL` / `COMMON_TRACKS` の折れ線を補間して、月・地球・雲・水平線・船の大きさを決める（`poseAt()`）。**構図や見せ場のタイミングを変えるときは、折れ線だけを直す**（夜の時刻とカメラの向きは `sky.ts` の `HOURS` / `AZIMUTH` / `PITCH`、帆船の横位置は `scene.ts` の `BOAT_WIDE` / `BOAT_TALL`、灯台は `BEACON`、夜明けの進み方は `DAWNING` / `SUN_EL` / `EXPOSURE`、街は `CITY_AZ` / `CITY_SCALE` / `CITY_LIGHT`）。
- **章のあいだの `[data-interlude]`**（moon / entry / clouds / landfall）は景色を見せる区間。moon にだけ、縦書きのひとこと（`.interlude__line`。「まず遠くから、全体を見る。」）を置く。entry・clouds・landfall は景色だけにする（気取った言葉を重ねない）。高さは global.css の `.interlude`。
- **章ごとに組み方を変える**: Hero＝縦書きの見出し / About＝大きな一文と、数字を文章に組み込んだ実績 / Services＝1つずつ右へずらす / Works＝代表2件（`featured`）＋分類ごとの一覧 / Tech＝技術名そのものを大きく組み、右を空けてマスコットを出す（`scene.ts` の `MASCOT_AT`）/ Process＝横一本の航路。同じ形のカードを並べない。

| 用途 | 書体 | CSS 変数 |
|---|---|---|
| 見出し・数字・技術名・社名 | Zen Old Mincho（明朝） | `--font-display` |
| 本文・ボタン・nav | Zen Kaku Gothic New | `--font-body`（`--font-ui` も同じ） |

- フォントは **`src/styles/fonts.css` ＋ `public/fonts/` で自己ホスト**。`astro:fonts` は使っていない（Google Fonts から取得するため、外向き通信のない環境でビルドできない）。書体×太さごとに `X.woff2`（いま画面に出ている文字。4つで約160KB）と `X-more.woff2`（かな・記号・ほかの箇所で使う漢字）の2つに分け、`unicode-range` を重ならないように付けてある。`-more` は、1つ目に無い文字が出たときだけブラウザが取りに行く。最初の画面で使う2つは `Base.astro` が preload する。
  - **本文を直したら `pnpm subset:fonts --check`**（通信しない）で、足りない漢字がないかを調べる。足りないとき・大きく書き換えたときは、`pnpm build` → `pnpm subset:fonts --apply` → `pnpm build` で作り直す。どの書体・太さで何の文字が出ているかは `scripts/font-usage.mjs` が手元の Chrome で開いて数え、文字だけを Google Fonts に送る。
  - 画面に文字を出すファイルを増やしたら `scripts/subset-fonts.py` の `SOURCES` に、スクリプトがあとから入れる文言は `DYNAMIC` に足す。
- `src/styles/global.css` の `:root` にトークンを集約。色は `--night` / `--night-deep` / `--indigo` / `--ember` / `--gold` / `--ash` / `--smoke` / `--smoke-dim`、罫線は `--rule` / `--rule-soft` / `--rule-ember`。DOM の背景色は **WebGPU も WebGL2 も使えないときのフォールバック**（描画に成功すると `<html>` に `has-ember` が付き、body の背景が透明になる）。
- **夜の地の上の小さな文字にアクセント色を使うときは `--gold`**（12.9:1）。`--ember` は線・発光・大きな面に使う。
- 共通クラス: `.container` / `.sec`（`__title` / `__head`）/ `.split`（左に章題・右に本文）/ `.rows`（題と説明の表）/ `.link` / `.btn` / `.lead` / `.sr-only` / `.ignite`。
- 連番・英大文字の eyebrow・英語の章ラベルは使わない。
- 行長は `ch` ではなく `em` で指定する（`ch` はラテン「0」の字幅基準で、和文だと想定の半分程度の幅になる）。

## 背面のステージ（`src/lib/stage/`）

ページ全体の背面に固定した1枚のキャンバス（`Base.astro` の `<canvas class="ember-stage" data-ember-canvas>`）。three.js は使わず、**WebGPU を優先し、使えなければ WebGL2 で、同じシェーダーから同じ絵を描く**（`?stage=webgl2` で強制できる。どちらで描いているかは `<html data-stage>`）。`Base.astro` が初回描画後に動的 import し、使う方の描画側だけを取りに行く。どちらも使えなければ何も描かず、CSS の背景だけになる。

**どの層も状態を持たない**: 粒の番号・時刻・`frame.ts` の値だけから、その瞬間の位置と色を頂点シェーダーで求める。見えない層は描くものの一覧に入れないだけで費用がかからない。前のフレームの結果に頼る仕組み（流体・粒の積分など）は足さない。

| ファイル | 役割 |
|---|---|
| `scene.ts` | 駆動部（`initStage()`）。スクロール・ポインタ・時刻から毎フレームの値を求め、描くもの（`draws`）を奥から順に並べる。空の色 `SKY`、画質の段階 `QUALITY`、高精細の画面 `FINE`、最初の海のピント `FOCUS`、星座の名前、日の出 |
| `frame.ts` | 1フレームぶんの値の置き場。vec4 の配列1本を、そのまま uniform として送る。並びは `S`（全体）と `J`（月・地球・雲）。日の出の太陽の位置 `SUN` |
| `shader.ts` | WGSL → GLSL の変換と、粒・絵を貼る四角形の頂点シェーダー |
| `layers.ts` | 層ごとのシェーダー（空・星屑・天の川・星・星座線・Hero と 404 の海・花火・流れ星・星屑の線・海の絵・マスコット）と、その一覧 `layers()`、粒の数 `COUNT` |
| `journey.ts` | 旅の折れ線と、月・地球・突入の炎・雲海のシェーダー |
| `dawn.ts` | 旅の終わり。夜明けの空（大気の光の散乱）・立体の波の海・東京の街明かり |
| `abyss.ts` | 404 ページの悪夢（街・石の「404」・赤い月・穴の奥） |
| `sky.ts` | 本物の星空。旅の位置 → 夜の時刻とカメラの向き。星座の名前 `FIGURE_NAMES` |
| `play.ts` | 遊べる仕掛けと、ひとりでに起こる流れ星・花火 |
| `seaside.ts` | 海の上の絵（帆船・灯台と、ときどき起こる出来事） |
| `mascots.ts` | 技術名に触れると組み上がるマスコット |
| `sprites.ts` | Canvas 2D の図形を、粒に分解する（マスコット）/ 1枚の画像にまとめる（海の絵） |
| `post.ts` | 仕上げ。ブルーム・文字の裏の抑え・sRGB への変換 |
| `webgpu.ts` / `webgl2.ts` | 描画側。パイプラインとテクスチャの準備、画面への出力だけを受け持つ |

- **シェーダーの書き方**（`*_CORE`。決まりは `shader.ts` の冒頭）: WGSL で1つだけ書く。変数の型を必ず書く / `select`・行列・構造体・ポインタを使わない / uniform は `S_名前` / `J_名前` で読む / 粒の層は、色を `gCol` に書き、位置と大きさを戻り値にする。`target` や `from` は WGSL の予約語。失敗はコンソールに `[stage]` 付きで出て、WebGPU で描けないときは WebGL2 に切り替わる。
- **月と地球**: 画面上の円に球の法線を立てて描く（半径を画面の高さより大きくすると地平線になる）。画像は NASA のパブリックドメインの地図から `pnpm gen:globes` で焼く（`design/moon/`・`design/earth/`）。`moon.webp` は上 2/3 が明るさ、下 1/3 が標高の傾き。月の上空（v 0.5〜2.7）では**ポインタが太陽になり**、クレーターの影が動く。
- **雲海**: 半分の解像度のレイマーチ。雲の中を抜ける間（雲の層に目の高さがある間）は、奥から近づいて後ろへ抜ける雲のかたまりを `globes()` で重ねる。もとになるノイズは、読み込み後に GPU で作る（`NOISE_CORE`）。
- **星空**: `public/stage/stars.bin`（5.0 等より明るい 1631 個と星座線。`pnpm gen:stars`、出典は `design/stars/`）を、旅の時刻と向きに合わせて投影する。雲を抜けたあとは星座線がうっすら出る。空の見える所で星にポインタを合わせると、その星座の線が灯り、名前（`[data-star-name]`）が本文の文字を避けて添えられる。星座を増減したら、`scripts/generate-stars.mjs` の `FIGURES` と `sky.ts` の `FIGURE_NAMES` の並びをそろえる。
- **水平線**: Hero の海 → 雲を抜けた先の高い水平線 → フッターの上端（画面に出ているフッターの割合）へつながる。**海は2種類あり、わざと見え方を変えている**（最後の海を見せ場にするため、最初の海に同じ描き方を使わない）。Hero と 404 の海は、版画のような点描（`layers.ts` の `sea`。うねって途切れる波の筋と、縁の崩れた月の道）。**カメラの被写体深度**を持ち、ピントの外れた波は溶けて、強いきらめきは縁のある光の玉になる（`blurAt()` / `gDisc`。ピントは `scene.ts` の `FOCUS`。開いた直後に手前から帆船へ送り、ポインタを海に置くとそこへ合わせ直す）。雲を抜けたあと（v > 5）の海は、波を立体として追って空・月・街・灯を映す面（`dawn.ts` の `ocean`。夜の間は見えない細かい波を省いて軽くし、月の光の道には瞬く光の粒 `facets()` を重ねる）。
- **夜明けの空**（`dawn.ts` の `dawnSky`）: 太陽の光が空気・もや・オゾンで散る様子を足し合わせるので、薄明の藍から茜、朝の金までの色は太陽の高さだけで決まる。色を直接指定する所はなく、明るさは `EXPOSURE` で合わせる。雲海と同じ半分の解像度で先に描き（`render()` の `first`。雲海とはどちらか一方だけ）、海も同じ絵から映る空の色を拾う。
- **東京の街**（`dawn.ts` の `city`）: 東京湾の沖（横浜の沖合）から見た方角どおり、街は北北東、日の出は東北東にある。粒や画像ではなく式で描き、同じ式で水面に映す。
- **日の出**（`[data-sunrise]` のあるページだけ）: 最後まで読むと、水平線から太陽が昇る。日の出の間は、流れ星と花火を止める。**水平線のすぐ上には文字を置かない**（明るさの変わる空の上では、濃い文字も淡い文字も読みにくい）。住所はフッターの下の段に置き、フッターのナビは太陽の光の道をよけて2段に組む。
- **遊べる仕掛け**（`play.ts`。一覧はファイルの冒頭。動きを減らす設定では無効）: 空のクリックで星が押される / 海のクリックで波紋 / 長押しで星を集めて花火 / ドラッグで星屑の線 / ダブルクリックで流星群 / すばやく5回で9秒間の花火 / 見出しのクリック（`motion.ts` が `ember:reignite` を出す）とタブに戻ったときに流れ星。文字の上（`TEXTY`）では、ドラッグを文字選択に譲る。知らせは `Base.astro` の `[data-stage-toast]`（`role="status"`）に出す。
- **海の出来事**（`seaside.ts`。海が見えている間だけ、4〜10 秒おき・同時に3つまで。動きを減らす設定では起きない）: 豪華客船 / 魚 / イルカ / クジラ / ヨット / 天灯 / カモメ・熱気球・岩に座る麦わら帽子の女の子（この3つは夜明け）。絵は `PICTURES`、重みと条件は `MAKERS`、朝の逆光での明るさは `MORNING`。
- **マスコット**（`mascots.ts`。マウスのときだけ・横長の画面だけ・動きを減らす設定では出ない）: `[data-mascot]`（言語とフレームワークの名前）に触れると、粒が飛んで `MASCOT_AT` で形に組み上がる。形は Canvas 2D で描き起こしたシルエット（`MASCOT_SPRITES`。公式の画像は使わない）。Go の Gopher は CC BY 4.0（Renee French）なので、Tech の章の下にクレジットを出している。表示名 → 形の名前は `src/lib/mascot-keys.ts`。
- **文字を読みやすくする合成**（`post.ts` の `readable()`）: 本文の列（横長の画面では左寄り、縦長では全幅）の裏を暗くし、Hero と Contact 以外の章では輝度を 0.07 以下に抑える。`--smoke` の文字が、どんな景色の上でも 4.5:1 を保つ値なので、上げるときは文字色とあわせて見直す。`[data-interlude]` が見えている帯では抑えない。Tech は右を空けて月と雲を見せる。
- **調整用の URL**: `?stage=webgl2` / `?sea`（出来事が 1.5〜3 秒おき）/ `?sea=fish`（それだけ起きる。`<html data-sea-event>` に名前が出る）/ `?sea=none` / `?mascot=go`（組み上がったまま残る）。
- **負荷の設計**
  - 描画解像度は CSS ピクセル等倍が基本。高精細の画面の WebGPU では、読み込み後に GPU の描画時間を測り、余裕があるときだけ PC 1.5 倍・スマホ 2 倍で描く（`FINE`。重くなれば戻す）。ブルーム・雲・夜明けの空は、常に等倍の半分以下で描く。
  - フレーム時間の移動平均で `QUALITY` の段階（解像度・粒の割合）を上げ下げする。下げても速くならないとき（省電力モードなど）は元の画質に戻す。描く間隔は毎秒 60〜90 枚に収め、放置しても落とさない。
  - `earth.webp` とマスコットの形は、近づいてから用意する。section の位置はリサイズ時と `ResizeObserver` でだけ測り、スクロール中はレイアウトを読まない。
  - `prefers-reduced-motion` では時間を止め、変化があったときだけ1枚描く。
  - **キャンバスは毎フレーム描き変わるので、その上に `backdrop-filter` を置かない**（置いた範囲が毎フレームぼかし直しになる）。半透明の塗りで代用する。同じ理由で、演出のアニメーションは `opacity` / `transform`（と色）だけで作り、`filter: blur` や `text-shadow` は動かさない。

**404 ページ**（`src/pages/404.astro`・`src/lib/stage/abyss.ts`）: ここだけは、ゴシックホラーの悪夢。霧に沈んだ聖堂の街に石の「4 ◯ 4」が立ち、黒い影がひとり立つ小舟がいる（`seaside.ts` の `skiff`。影は `public/stage/rider.webp` で、/karu の主人公の立ち姿を `design/yoru/art/rider.py` で焼いたもの。まわりの気配は `layers.ts` の `aura`）。画面のどこかを押すかキー入力をすると、窓の灯が消え、赤い月が昇って石の輪にはまり、内側から朽ちて穴になる。穴の奥には門がどこまでも続く（section の `data-moonless`。`scene.ts` が `<html data-moon="below">` → `"up"` を付ける。進み方は `abyss.ts` の `RISE` / `ROTS` / `HOLLOW` / `COMES`）。**正体を見せないのが決まり**で、目玉や触手のような分かりやすい怪物は出さない。奥に立つものは、ポインタを穴に重ねると消え、見ていない間に近づく。穴を押すと灯りが消えてさらに近づき、最後は穴からいなくなって岸に立つ。霧の向こうの細い塔は歩く（`strider()`）。空・星・流れ星・花火・海の出来事は出さず、`abyss` の層と点描の海（色は `S.top` の4つめ）・小舟・影の気配だけを描く。街と数字の形は `drawRuins()` が Canvas 2D で描き、このページでは使わない地球の画像の枠で渡す。層はこのページでだけ作る（`layers.ts` の `plan()`）。穴が開ききると `<html data-hole="open">` が付き、**画面ごとゲームの題になる**。小舟が手前へ寄り、ページの文字は消えて、`NEW GAME`（`[data-enter]`。/karu の記録があれば `CONTINUE`）だけが残る。文字を足さない。ヘッダーは、画面の上へポインタを寄せるかキーで選ぶと戻る。動きを減らす設定では、ページの文字を残したまま同じ釦を出す。パソコンの広い画面で WebGPU が使えるときは、押すと小舟が穴へ入り（`stage:sail`）、穴へ落ちる演出（`src/lib/plunge.ts`）のあと `/karu` へ移る。着いた側では釦をもう押させず、初めてなら冒頭の話 → 題、続きなら題を見せてから、着地（`src/lib/karu/fall.ts`）で始まる。それ以外では、下の「海図の外」が始まる。動きを減らす設定では、はじめから穴が開いていて動かない。ステージが使えない環境では、文字の「404」（`.lost__code`）を出す。押す前の案内は「画面には、触れないでください。見つかってしまいます。」だけで、押したあとに知らせは出さない。血や傷は描かない。トップ以外のページでは Header / Footer のナビが `/#about` のようにトップへ戻るリンクになる。

## 海図の外（`src/lib/depths/`）

404 の穴の奥に入ると始まる、一人称の短編ホラー（全五章・結末 3 つ）。**設計・物語・謎解きの答えは `design/depths.md`**。`404.astro` が、ボタンを押されたときにだけ動的 import する（それまでは何も取りに行かない）。背面のステージとは別に、専用の WebGL2 の描画を `<dialog class="depths">` の中に持つ。開いている間は `stage:rest`（`CustomEvent<boolean>`）で、うしろのステージを止める。外部の素材・ライブラリは読み込まず、形・模様・音はすべてコードで作る。

| ファイル | 役割 |
|---|---|
| `index.ts` | 入口。題・メニュー・操作（キーボード・マウス・タッチ）・毎フレームの進行・保存（`localStorage` の `umi-no-soto`） |
| `story.ts` | 文章のすべて（記録・壁の字・台詞・結末・画面の文言） |
| `levels.ts` | 場所の地図（文字で描いた升目）と、置いてあるもの |
| `game.ts` | 進み方のすべて（移動・当たり判定・影の動き・謎解き）。描画も音も知らないので、Node だけで動く |
| `build.ts` / `props.ts` / `mesh.ts` / `writing.ts` | 建物・小物・人の形・壁の字を組み立てる |
| `render.ts` / `shaders.ts` / `materials.ts` | 描画（灯の影・霧・濡れた床の映り込み・滲み）。場所ごとの色と霧は `MOODS` |
| `figures.ts` | 彫った形（石像・灯を持つ左手・浜の子ども）の読み込み |
| `audio.ts` | Web Audio で作る音 |

- **地図・謎解き・影の動きを変えたら `pnpm check:depths`**。升目の食い違い、行けない場所、3 つの結末までの通し、すべての燭台からの再開、「追われない」設定を調べる。
- **彫った形**は `design/depths/figures.mjs` に、塊の足し引きで書く。`pnpm gen:figures` が [Sculta](https://github.com/wrong-nebula/sculta)（GPL-3.0）の WebAssembly 版で1枚の皮にし、くぼみの暗さまで焼いて `public/depths/figures.bin` に出す。Sculta は依存に入れず、サイトにも載せない（作り直すときだけ、プロジェクトの外へ取ってきて `SCULTA` で場所を渡す）。`figures.bin` は直接編集しない。
- 文章を変えたら `pnpm subset:fonts --check`。文章の漢字は、使う書体（本文 400・明朝 700）の `-more` にだけ入れる（`subset-fonts.py` の `STORY`）。
- **怖さの決まり**: 血・傷・急な大きい音は使わない。影の顔は見せない。言葉は、記録か、その場で見えたことだけを書く。
- 開いている間のキーは `window` の捕捉フェーズで受ける（選択肢が消えると、焦点が `<dialog>` の外へ出るため）。Esc は自分で処理する（`<dialog>` の `cancel` に任せると、続けて押したときに画面ごと閉じる）。
- 調整用の URL: `/404?depths=town`（その場所から始める。`gate` / `hall` / `town` / `church` / `deep` / `shore`）。`?depths` を付けると `window.depths` から中身を触れる。

## 名を刈る夜（`/karu`・仮題）

会社サイトとは独立した、眺めて育てるゲーム（パソコン専用・`noindex`・サイトマップから除外）。3D 版（`/yoru`）は削除済み。

- **本番に出すたびに、`karu.astro` の `VERSION` を上げる**（題の画面とタブに出る。どの版が載っているかを、画面で確かめるため）。
- 2D の大群を薙ぎ払う、最後まで進む版。中身は `src/lib/karu/`。描画は生の WebGPU（`gpu.wgsl`）で、three.js は使わない。
- 買うのは力・手数・魂呼びと、姿ごとの異能だけ。技と必殺技（`ults.ts`）は、力と手数の段（`sim.ts` の `NEED`）で勝手に覚える。
- はじめて遊ぶときは、話のあとに導入の場面（`index.ts` の `slain()` → `risen()` → `dawn()`、動きは `scene.ts` の `slay()` / `wake()`）を挟んでから始まる。この間は `sim` を進めない。「とばす」で終わりへ飛べる。題と話の間は景色を止めておき（`index.ts` の `started`）、話を流している間は、後ろを必ず黒く覆う。
- 敵には体力があり、大ボスを倒すごとに上がる。最初の夜だけは転生の札が無く、最初の大ボスとの決着がつくと場面に入り（`sim.ts` の `doom` → `awaken()`）、そこで最初の必殺技を得て次の夜へ進む。体の動きは `rouse.ts`、画面を覆う絵と言葉は `awake.ts`、真っ暗な画面に粒で描く字と炎は `souls.ts`、順番は `index.ts` の `roused()`。一度は敗れるのは、最初の大ボスと最後の相手だけ（`LOSSES`）。最後の相手は、敗れた夜にはもう来ず、次の夜に必ず倒せる。今夜の大ボスを倒すまで、転生はできない（`barred()`）。大ボスを倒すと、力・手数・魂呼びの段がまとめて上がる（`leap`。ただでもらった段は `free` に控え、値段には入れない）。最後の相手だけは専用の戦い方をする（`scene.ts` の `KING`）。
- 主人公は、冒頭と結末の絵（`public/karu/mov/`）と同じ騎士。転生するほど鎧が黒くなり、角が伸びて、最後は結末の絵の角の騎士になる。体（`hero/`）・翼と尾（`part/`）・武器（`arms/`）・必殺技の帯（`cut/`）を足すときは、同じ画風（濃い影・はっきりした線・傷だらけの板金鎧・緋い布）にそろえる。兜を替えたら、目の場所（`grain.ts` の `EYES`）も直す。
- 体を眺める画面（姿見）は無くした。戻さない。騎士を隠す飾り（名札・動物・町・品）は描かず、画面に見えない体の変化は知らせない（`grain.ts` の `WORDS` で中身が空の部位）。目は、いつも赤。
- 体力が尽きて、敵に押し切られ吹き飛ぶ場面は、残すと決まっている。
- 描画の作り（`render.ts`・`gpu.wgsl`）: 敵・粒は構造体の配列（AoS）で GPU に置き、計算シェーダーが生きている粒と画面に見える敵だけを選り分けて、間接描画で描く。敵を先に描き、隠れる所の空と地面は計算しない。流体の圧力は、16×16 の升目ごとに 4 回分をまとめて解く。流体と共通の関数は `gpu.wgsl` の `//#shared` / `//#screen` に置く。
- 細かい粒（種類 5。`gpu.wgsl` の `shed` / `crumble` / `exhale`）は、技の光・倒れた敵・体の気の、いまの形から毎フレーム生む。技の光の種類を足したら、`shed` に形を書く。斬撃・三日月・輪の面は `dusty()` で粒の集まりに見せる。量は `u.light[15].w`（動きを減らす設定と、画質を下げたときは少なくする）。
- 敵の並びを項目別の配列（SoA）にしたこともあるが、GPU では速くならなかった（1体の計算で全項目を読むため）。
- 敵は最大 5 万体（`sim.ts` の `HORDE`）。数は `hordeOf()` が夜・勢い・魂呼びから決め、2回目の転生のあとの魂呼び 14 段（`CROWDED`）で最大になる。そこから先の魂呼びは、得る魂だけを増やす。画面の「押し寄せる敵」と同じ値を描く。近くの 9000 体までは1体ずつ戦わせ（`gpu.wgsl` の `march`）、残りは押し合いや間合いを省いた大群（`tide`）として、画面の奥まで埋める（広がり・霧・刃の届きは uniform の `sea` / `sea2`）。群れの絵4組は、始める前にすべて GPU へ載せる。重い機械では、解像度より先に、描く敵の数を減らす（`scene.ts` の `thin`）。
- 主人公が強くても、敵は雪崩れ込んでくる（`scene.ts` の `suffer()` が決める `flood`。`gpu.wgsl` では、ふだんの技の刃を一部の敵がくぐり抜ける。必殺技は残さず薙ぐ）。打ち込まれた数だけ体力（`sim.ts` の `vigor`。保存しない）が減り、尽きると勢い（`tide`）が 0 に戻って一段ずつ上がり直す。魂と強化は減らない。必殺技と場面の間・最初の夜は減らない。
- 敵は、近くの群れも奥の大群も、主人公へ向かって集まる（`march` / `tide`）。左へ通り過ぎさせない。
- 勢いは、得る魂の倍率でもある（`sim.ts` の `SURGE`。×1〜×100）。戦い続けるか、中ボスを倒すと一段上がる。中ボスは波で来て（`RUSH`）、同時に8体まで。倒すごとに魂がまとまって入る（`slay()`）。場面の間は `sim.stage` を立てて、勢い・中ボス・大ボス・ひとりでの転生を待たせる。
- 転生で得るものは掛け算で効かせる（転生そのものは `STEP`、札は `FATE`、器は `rites.ts` の `riteForce`）。器と札の説明は、`riteRead()` などが実際の数から作るので、効き目を変えても食い違わない。
- 寄り道の転生（`ways.ts`）で力尽きる姿は、膝をついてうなだれる `SLUMP`。立ち絵を回して寝かせない。
- 流体（`fluid.wgsl`）と粒は、斬撃・命中・体の気からだけ出す。何もない所から湧かせない。
- 必殺技の帯の絵は `public/karu/cut/`（姿の番号）、話の絵は `public/karu/mov/`（`movie.ts` の `STORY`・`LEARNED`・`FINALE`）。結びのスタッフロールは `karu.astro` の `.roll` と `credits.ts`。
- 場面を確かめるときは `/karu?karu` で始めてから、コンソールで `karu.scene.debug.come(0); karu.sim.defeat()`（最初の夜の終わり）/ `karu.finale()`（結末）。
- 進み方（`sim.ts`）は描画も音も知らない。数字や言葉（`data.ts`）を変えたら `pnpm check:karu`。**通しは約20分**で、夜ごとの長さ（`NIGHT`）から、目標の魂や敵の体力を読み込み時に計算する。転生は 19 回（`data.ts` の `REBIRTHS`）。
- 画面を開いている間は、触らなくても進む（強化は最初から自動。転生も、押さなければ `REST` 秒でひとりでに進む。**転生の器だけは自動にしない**）。使っていない点の数は、「転生の器」の釦に出す。器の使い方は、はじめて開いたときに1度だけ教える（`guide.ts`）。別タブと Esc では止める。待ちと時刻は `clock.ts` の `after()` / `now()` を使う。
- 場面を見せている間は、敵を主人公に寄せない（`wards.ts`）。戦いの中で言う言葉は `lines.ts` の `SPOKEN` だけ。
- 記録の形を変えたら `sim.ts` の `r` を上げる。合わない古い記録は、控えを残して最初から始める（`index.ts`）。
- `data.ts` には物語の先が全部書いてある。公開の場所（コミットメッセージ・PR・説明書）に中身を書かない。
- 文言を変えたら `python3 scripts/subset-yoru-fonts.py --check`。

## DOM の挙動

- **`src/lib/env.ts`** — 共有の部品（`reducedMotion()` / `canHover()` / `clamp01()` / `onScrollFrame()`）。**スクロール連動の処理は `onScrollFrame()` に登録する**（scroll/resize を1つのリスナーと rAF にまとめ、1フレーム1回に間引く）。
- **`src/lib/motion.ts`** — `.ignite`（一字ずつ火がつく見出し。`src/components/Ignite.astro` が文字を分割し、読み上げ用の全文を `.sr-only` で別に出す）の点火、`[data-glow]`（ポインタに追従する火影）、`[data-flow]`（工程リストの導火線。スクロール量を `--p` に書き込み、火が届いた工程に `.is-reached`）、ヘッダーの自動表示/非表示（`data-scrolled` / `data-hidden`）。
- **`src/lib/ui-chrome.ts`** — `[data-reveal]` の出現（フェードアップ）/ カスタムカーソルとマグネットボタン / スクロール進捗と nav の現在地 / 経過年数（`[data-years-since]`）の再計算 / カウントアップ / メールのコピー。**必要な `data-*` 属性はこのファイル先頭のコメントに一覧がある**。要素が無い機能は黙ってスキップする。
- **`src/lib/sparks.ts`** — DOM の小さな火の粉（Web Animations API で transform / opacity だけ。動きを減らす設定では出さない）。見出し・ボタンにマウスを乗せるとポインタの位置から立ちのぼる（マウスのときだけ）/ メールのコピーに成功するとボタンから弾ける（`ember:copied`）/ カウントアップが終わると数字から散る（`ember:counted`。どちらも `ui-chrome.ts` が出す）/ FAQ の質問を開くと印から舞う（`toggle` を捕捉フェーズで受ける）。
- **小さな仕掛け（CSS）**: 文字を選択すると火の色になる（global.css の `::selection`）/ ヘッダーのロゴにマウスを乗せ続けると、印の上に小さな炎が灯る（`Brand.astro` の `.brand__mark::after`）。
- **`src/lib/console-ember.ts`** — 開発者ツールのコンソールに出す炎の ASCII アートと挨拶。

Hero の演出は「見出しの点火（0.5秒から一字ずつ）」「ヘッダー（0.9秒）」と、景色の現れ方が重なる前提で調整している。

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
| 会社情報（社名・メール・代表者・設立・所在地） | **`src/data/site.ts` の `company`**（会社概要の表・フッター・JSON-LD がすべてここから生成される） |
| 会社概要の行構成 | `src/pages/index.astro` の `overview` 配列（値は `src/data/site.ts` から取る） |
| 構造化データ（JSON-LD） | `src/pages/index.astro` の `jsonLd`（`Base.astro` が `<head>` に出力） |
| title / meta description | `src/pages/index.astro` の `<Base>` 呼び出し（`Base.astro` が先頭に社名を付けて「Promethix LLC | …」にする） |
| OGP / ロゴ / アイコン画像 | `design/icon.svg`（アイコンの元。満月を背にした帆船で、マストと帆が社名の「P」になっている）/ `design/logo.html` / `design/og.html`（OGP に重ねる文字）を編集し、`pnpm build` のあとに `pnpm gen:images`。OGP はビルド済みのトップページを Chrome で開いて、背面のステージごと撮る（スクロール位置は `scripts/generate-images.mjs` の `OG_SCROLL`）。`public/` の画像は直接編集しない |
| 背面の景色（構図・タイミング） | `src/lib/stage/journey.ts` の折れ線（`WIDE` / `TALL` / `COMMON_TRACKS`）。夜の空の色は `scene.ts` の `SKY`、夜明けは `DAWNING` / `SUN_EL` / `EXPOSURE`、粒の数は `layers.ts` の `COUNT`、章との対応は各 section の `data-journey` |
| 星空・旅の時刻 | `src/lib/stage/sky.ts`（時刻と向きの折れ線・星座の名前）と `scripts/generate-stars.mjs`（星座線） |
| 海の上の絵・出来事 | `src/lib/stage/seaside.ts` の `PICTURES`（絵）と `MAKERS`（出来事） |
| 最初の海（Hero・404） | `src/lib/stage/layers.ts` の `sea`（ピントは `scene.ts` の `FOCUS`） |
| 404 の景色 | `src/lib/stage/abyss.ts`（小舟は `seaside.ts` の `skiff`、影の気配は `layers.ts` の `AURA`、題の文字は `404.astro`） |
| 「海図の外」の文章・地図・難しさ | `src/lib/depths/story.ts` / `levels.ts` / `game.ts`（設計は `design/depths.md`） |
| 東京の街・夜明けの空・最後の海 | `src/lib/stage/dawn.ts` |
| 景色のあいだのひとこと | `src/pages/index.astro` の `.interlude__line` |
| 技術タグのマスコット | `src/lib/mascot-keys.ts`（タグの表示名 → 形の名前）と `src/lib/stage/mascots.ts` の `MASCOT_SPRITES`（形） |
| フォント | `scripts/subset-fonts.py`（書体と太さは `FAMILIES`）。`src/styles/fonts.css` と `public/fonts/` は作られたものなので、直接編集しない |
| チームでの活動年数 | **`src/data/site.ts` の `milestones`**（起点の年月だけを持つ。`longestCareerSince`（メンバー最長のエンジニア歴）は現在は非表示で、値だけ残している。表示する「◯年」は SSR で `yearsSince()` が初期値を出し、ブラウザ側で `ui-chrome.ts` の `initElapsedYears()` が `[data-years-since]` を「今日」で計算し直すため、年が明けても再ビルド不要。`public/llms.txt` だけは静的なので「2017年から」のように起点年で書いてある） |
| グローバルナビ | **`src/data/site.ts` の `siteNav` 配列**（Header / Footer が共有） |
| フッターのレイアウト・コピーライト表記 | `src/components/Footer.astro`（社名・メールの値自体は `src/data/site.ts`） |
| 配色・タイポグラフィ | `src/styles/global.css`（`:root` 変数） |
| 旧デザイン（骨色）の元データ | `design/reference/`（現行デザインの参照元ではない） |
| LLM 向けサイト概要 | `public/llms.txt`（`index.astro` の各配列と内容が重複するため、サービス・技術スタック・強みを変えたら合わせて更新する） |

**Works（実績）掲載時の制約**: 守秘義務のため、プロジェクトのコードネーム・クライアント名・業界（ドメイン）は記載しない。掲載してよいのは「システム種別・機能・規模感・公開されている技術スタック」まで。

## デプロイ

`pnpm build` で `dist/` に静的ファイルを生成（`compressHTML: true`）。`astro.config.mjs` の `site` は本番ドメイン `'https://promethix-tokyo.com'` に設定済み（canonical / OGP 絶対URL / sitemap / JSON-LD の基準）。JSON-LD 側は `Astro.site` を参照するので、ドメインを変える場合は **`astro.config.mjs` の `site` と `public/robots.txt` の `Sitemap:` 行の2箇所**を更新すればよい。
