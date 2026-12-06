# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## コマンド

```sh
pnpm dev        # 開発サーバー起動 (http://localhost:4321)
pnpm build      # 静的ファイルを dist/ に出力
pnpm preview    # ビルド結果をローカルプレビュー
pnpm gen:images # design/*.svg → public/*.png を再生成（OGP・ロゴ・アイコン）
pnpm subset:fonts # フォントのサブセットを作り直す（--apply で反映。要ネットワーク）
```

- パッケージマネージャは **pnpm**（`pnpm-lock.yaml` / `pnpm-workspace.yaml` で管理）。
- テストランナー・リンタの設定はない。変更の妥当性チェックは実質 `pnpm build` が通るかどうか。型は `tsconfig.json` が `astro/tsconfigs/strict` を継承して厳格。
- **Node バージョン**: pnpm CLI は Node ≥22.13（LTS）が必要。この環境のシェルは既定で nvm LTS（≥22.13）が有効なため、`pnpm` をそのまま実行してよい（`nvm use --lts` を毎回挟む必要はない）。万一古い Node に落ちて起動エラーになった場合のみ `nvm use --lts` するか、最終手段として `node_modules/.bin/astro dev|build|preview` を直接叩く。

## アーキテクチャ概要

Astro 6 製の静的コーポレートサイト（受託開発会社 Promethix LLC）。ルーティングはファイルベースだが、**実体は単一ページ構成**で、全コンテンツが `src/pages/index.astro` に集約された1枚もののランディングページ。外部 API・CMS 連携はなし。

**データ駆動パターン**: `index.astro` のフロントマター（`---` ブロック）で配列（`strengths` / `services` / `works` / `flowSteps` / `plans` / `processNotes` / `overview` / `techStack` / `faqs`）を定義し、テンプレート側で `.map()` してセクションを描画する。コピーや実績を増減するときは、HTML を直接いじるのではなく **これらの配列を編集する**のが基本。

**共有データの単一ソース**: 会社情報（社名・メール・代表者・設立・所在地）とグローバルナビは **`src/data/site.ts`** に集約されており、`Header.astro` / `Footer.astro` / `Base.astro` / `index.astro`（本文・JSON-LD）がすべてここを参照する。社名変更・移転・メール変更・ナビ項目の増減は **このファイルだけを編集すればよい**（表示用の1行表記は `companyFullName` / `addressLine` が組み立てる）。「チームでの活動年数」「メンバー最長のエンジニア歴」も同じファイルの `milestones`（起点の年月）に集約し、表示する年数は `yearsSince()` が算出する。

**セクションとアンカーナビの同期**: `index.astro` の各 `<section>` は `id`（`hero` / `about` / `services` / `works` / `tech` / `process` / `faq` / `company` / `contact`）を持ち、`src/data/site.ts` の `siteNav` 配列がその `#id` にリンクする（Header / Footer が同じ配列を共有）。セクションを追加・改名したら `siteNav` を更新する（`scroll-margin-top` は global.css で設定済みなのでヘッダー被りは自動回避）。

**レイアウト**: `src/layouts/Base.astro` が全ページ共通の HTML シェル（`<head>`・フォント読み込み・スキップリンク・`Header`/`<slot />`/`Footer`）。Props は `title` / `description?` / `ogImage?` / `jsonLd?` / `noindex?` を受け取る。

**SEO / 構造化データ**: `Base.astro` の `<head>` で robots meta・canonical・OGP（`og:image` は `/og.png` をデフォルトに `Astro.site` で絶対URL化）・Twitter Card（`summary_large_image`）・JSON-LD を出力する。JSON-LD は **`index.astro` のフロントマターで `jsonLd`（schema.org の `@graph`: Organization+ProfessionalService / WebSite / FAQPage）を組み立て**、`<Base jsonLd={jsonLd}>` で渡す。会社情報は `src/data/site.ts` の `company`、ドメインは `Astro.site`（= `astro.config.mjs` の `site`）から取るため、表示・メタ・構造化データが食い違わない。FAQPage は `faqs` 配列から自動生成される（本文と構造化データの単一ソース）。サイトマップは `@astrojs/sitemap`（`astro.config.mjs` の `integrations`）が `sitemap-index.xml` を自動生成し、`public/robots.txt` から参照している。OGP/アイコン画像（`public/og.png` / `logo.png` / `apple-touch-icon.png`）の編集用ソース SVG と再生成手順は `design/` にある（`pnpm gen:images`）。

**パスエイリアス**: `@/*` → `src/*`（`tsconfig.json`）。

## スタイリング

デザインは Claude で作成した1枚もののビジュアル（元データは `design/reference/`、詳細はそこの README）を移植したもの。基調は **骨色 `#eeece7` の地に黒インク `#14141a`、アクセントは青 `#1f6feb`**。書体は3つで役割を分ける。

| 用途 | 書体 | CSS 変数 |
|---|---|---|
| 見出し（h1〜h4・FAQ の質問） | Zen Old Mincho（明朝） | `--font-display` |
| 本文 | Zen Kaku Gothic New | `--font-body` |
| ラベル・数字・タグ・nav・マーキー | Syne | `--font-ui` |

- フォントは **`public/fonts.css` ＋ `public/fonts/`（5ファイル・約420KB）で自己ホスト**。`astro:fonts` は使っていない（Google Fonts から取得するため、外向き通信のない環境でビルドできない）。@font-face が 144KB あるので HTML にインライン化させず `Base.astro` から `<link>` で読む。サブセットは「サイトに出現する文字を含むものだけ」に絞ってあるので、**本文に新しい漢字を追加したらサブセットを作り直す**こと（`pnpm subset:fonts` で確認、`python3 scripts/subset-fonts.py --apply` で反映）。
- フォントは `scripts/subset-fonts.py`（`pnpm subset:fonts`）が Google Fonts CSS API の `text=` を使って「サイトに出る文字だけ」のサブセットを書体×ウェイトごとに1ファイル取得している。以前は Google のコードポイント順チャンクをそのまま置いていたため 251ファイル・3.1MB あり、見出し1行のために漢字が16チャンクに散らばってファーストビューだけで 786KB を要求していた（現在は5ファイル・420KB）。**Syne は可変フォントなので `400..800` の範囲指定にしてある**（個別ウェイトで要求すると同じ内容の静的インスタンスが5個返る）。
- `src/styles/global.css` の `:root` にトークンを集約。色は `--bone` / `--ink` / `--ac` / `--ac-ink` / `--ac-bright` / `--muted` / `--label` / `--faint` / `--on-dark` / `--on-dark-dim`、罫線は `--rule-strong` / `--rule-card` / `--rule-row` / `--rule-hair` / `--rule-on-dark`。
- **小さな文字にアクセント色を使うときは `--ac-ink`**（`--ac` は骨色地で 3.93:1 しかなく本文サイズの AA に届かない。`--ac-ink` は 4.71:1）。
- 共通クラス: `.container` / `.section`（`--zone` = 薄い白の面、`--dark` = 全面反転）/ `.section-head`（`--wide`）/ `.eyebrow` / `.lead` / `.num` / `.btn`（`--solid` / `--outline`）/ `.cards`（`--wide`）/ `.card` / `.rows` / `.spec` / `.tags`。
- 影と角丸は使わない（カーソルリングの円だけが例外）。構造は罫線と余白で示す。
- 行長は `ch` ではなく `em` で指定する（`ch` はラテン「0」の字幅基準で、和文だと想定の半分程度の幅になる）。

**クライアントサイドの挙動は3つのモジュールに分離**（いずれも依存ライブラリなし）:

- **`src/lib/hero-particles.ts`** — Hero の WebGL2 パーティクル。Canvas 2D に "PX" を描いて不透明ピクセルを座標として抽出し、18000点を `POINTS` で描画する。下から集束・ポインタで反発・クリックで爆発・スクロールで散開。**GLSL は元デザインから一字一句そのまま**なので、見た目を変えたくないなら数式を触らないこと。`prefers-reduced-motion` では集束後の1フレームだけ描く。WebGL2 が無い環境では `null` を返して何も描かない。
- **`src/lib/stage.ts`** — ページ全体の背面に固定する WebGL2 の等高線ステージ（`Base.astro` の `<canvas class="stage" data-stage>`）。全画面1枚の三角形をフラグメントシェーダーで塗り、ドメインワープした fbm を `fwidth` で 1px の線にする（5本に1本が青の主曲線）。ポインタでくぼみ・クリックで波紋・スクロール速度で線がゆらぎ、場は本文より遅く流れる。**暗い帯（`[data-stage-dark]` を付けたセクション/フッター）の背景もここが塗る**ので、帯の境目はノイズでゆがんだ等高線になる。描画に成功すると `<html>` に `has-stage` が付き、そのときだけ CSS が `.section--dark[data-stage-dark]` の背景を透明にする（WebGL2 が無ければ元の DOM 背景のまま）。暗い帯を増やすときは `data-stage-dark` を付ける（最大4帯、隣り合う帯は自動でつなぐ）。`prefers-reduced-motion` では時間を止め、スクロール/リサイズ時だけ再描画する。Hero の GLSL とは独立しているので、こちらの数式は自由に調整してよい。
- **`src/lib/ui-chrome.ts`** — イントロオーバーレイ / `[data-reveal]` の出現 / カスタムカーソルとマグネットボタン / スクロール進捗と nav の現在地 / 経過年数（`[data-years-since]`）の再計算 / カウントアップ / メールのコピー。**必要な `data-*` 属性はこのファイル先頭のコメントに一覧がある**。要素が無い機能は黙ってスキップする。

タイミングは元デザインの値をそのまま使っている（イントロ 1100ms、カウントアップは表示から 2100ms 待って 1400ms、Hero の見出しは `animation-delay` 1.6s/1.76s）。**イントロと Hero の演出は重なる前提で調整されている**ので、片方だけ削ると「一瞬本文が見えて消える」ような破綻が起きる。

## 編集ガイド

| 変更したい内容 | 対象 |
|---|---|
| Hero の見出し・数字 | `src/pages/index.astro`（Hero セクションの `.hero__title` と `.stats` の `data-count`） |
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
| title / meta description | `src/pages/index.astro` の `<Base>` 呼び出し（`Base.astro` が会社名サフィックスを付与） |
| OGP / アイコン画像 | `design/*.svg` を編集して `pnpm gen:images`。**sharp は「システムにインストールされた書体」でしか描けない**ため、本体の Zen Old Mincho / Syne は使えずヒラギノの明朝・角ゴで代替している（出力は `public/og.png` / `logo.png` / `apple-touch-icon.png`）（OGP・ロゴ・アイコン・favicon は骨色の新デザインに揃えてある） |
| Hero のパーティクル（点数・字形・アクセント色） | `src/pages/index.astro` の `<script>` から `initHeroParticles()` に渡すオプション（既定 18000点 / "PX" / `#1f6feb`） |
| フォント | `public/fonts.css`（実体は `public/fonts/`）。手順は `design/reference/README.md` |
| チームでの活動年数・エンジニア歴 | **`src/data/site.ts` の `milestones`**（起点の年月だけを持つ。表示する「◯年」は SSR で `yearsSince()` が初期値を出し、ブラウザ側で `ui-chrome.ts` の `initElapsedYears()` が `[data-years-since]` を「今日」で計算し直すため、年が明けても再ビルド不要。`public/llms.txt` だけは静的なので「2017年から」のように起点年で書いてある） |
| グローバルナビ | **`src/data/site.ts` の `siteNav` 配列**（Header / Footer が共有） |
| フッターのレイアウト・コピーライト表記 | `src/components/Footer.astro`（社名・メールの値自体は `src/data/site.ts`） |
| 配色・タイポグラフィ | `src/styles/global.css`（`:root` 変数） |
| 元デザインとの対応・意図的な差分 | `design/reference/README.md` |
| LLM 向けサイト概要 | `public/llms.txt`（`index.astro` の各配列と内容が重複するため、サービス・技術スタック・強みを変えたら合わせて更新する） |

**Works（実績）掲載時の制約**: 守秘義務のため、プロジェクトのコードネーム・クライアント名・業界（ドメイン）は記載しない。掲載してよいのは「システム種別・機能・規模感・公開されている技術スタック」まで。

## デプロイ

`pnpm build` で `dist/` に静的ファイルを生成（`compressHTML: true`）。`astro.config.mjs` の `site` は本番ドメイン `'https://promethix-tokyo.com'` に設定済み（canonical / OGP 絶対URL / sitemap / JSON-LD の基準）。JSON-LD 側は `Astro.site` を参照するので、ドメインを変える場合は **`astro.config.mjs` の `site` と `public/robots.txt` の `Sitemap:` 行の2箇所**を更新すればよい。
