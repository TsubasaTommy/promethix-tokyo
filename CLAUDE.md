# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## コマンド

```sh
pnpm dev        # 開発サーバー起動 (http://localhost:4321)
pnpm build      # 静的ファイルを dist/ に出力
pnpm preview    # ビルド結果をローカルプレビュー
pnpm gen:images # design/*.svg → public/*.png を再生成（OGP・ロゴ・アイコン）
```

- パッケージマネージャは **pnpm**（`pnpm-lock.yaml` / `pnpm-workspace.yaml` で管理）。
- テストランナー・リンタの設定はない。変更の妥当性チェックは実質 `pnpm build` が通るかどうか。型は `tsconfig.json` が `astro/tsconfigs/strict` を継承して厳格。
- **Node バージョン**: pnpm CLI は Node ≥22.13（LTS）が必要。この環境のシェルは既定で nvm LTS（≥22.13）が有効なため、`pnpm` をそのまま実行してよい（`nvm use --lts` を毎回挟む必要はない）。万一古い Node に落ちて起動エラーになった場合のみ `nvm use --lts` するか、最終手段として `node_modules/.bin/astro dev|build|preview` を直接叩く。

## アーキテクチャ概要

Astro 6 製の静的コーポレートサイト（受託開発会社 Promethix LLC）。ルーティングはファイルベースだが、**実体は単一ページ構成**で、全コンテンツが `src/pages/index.astro` に集約された1枚もののランディングページ。外部 API・CMS 連携はなし。

**データ駆動パターン**: `index.astro` のフロントマター（`---` ブロック）で配列（`strengths` / `services` / `works` / `flowSteps` / `plans` / `processNotes` / `overview` / `techStack` / `faqs`）を定義し、テンプレート側で `.map()` してセクションを描画する。コピーや実績を増減するときは、HTML を直接いじるのではなく **これらの配列を編集する**のが基本。

**共有データの単一ソース**: 会社情報（社名・メール・代表者・設立・所在地）とグローバルナビは **`src/data/site.ts`** に集約されており、`Header.astro` / `Footer.astro` / `Base.astro` / `index.astro`（本文・JSON-LD）がすべてここを参照する。社名変更・移転・メール変更・ナビ項目の増減は **このファイルだけを編集すればよい**（表示用の1行表記は `companyFullName` / `addressLine` が組み立てる）。

**セクションとアンカーナビの同期**: `index.astro` の各 `<section>` は `id`（`hero` / `about` / `services` / `works` / `tech` / `process` / `faq` / `company` / `contact`）を持ち、`src/data/site.ts` の `siteNav` 配列がその `#id` にリンクする（Header / Footer が同じ配列を共有）。セクションを追加・改名したら `siteNav` を更新する（`scroll-margin-top` は global.css で設定済みなのでヘッダー被りは自動回避）。

**レイアウト**: `src/layouts/Base.astro` が全ページ共通の HTML シェル（`<head>`・フォント読み込み・スキップリンク・`Header`/`<slot />`/`Footer`）。Props は `title` / `description?` / `ogImage?` / `jsonLd?` / `noindex?` を受け取る。

**SEO / 構造化データ**: `Base.astro` の `<head>` で robots meta・canonical・OGP（`og:image` は `/og.png` をデフォルトに `Astro.site` で絶対URL化）・Twitter Card（`summary_large_image`）・JSON-LD を出力する。JSON-LD は **`index.astro` のフロントマターで `jsonLd`（schema.org の `@graph`: Organization+ProfessionalService / WebSite / FAQPage）を組み立て**、`<Base jsonLd={jsonLd}>` で渡す。会社情報は `src/data/site.ts` の `company`、ドメインは `Astro.site`（= `astro.config.mjs` の `site`）から取るため、表示・メタ・構造化データが食い違わない。FAQPage は `faqs` 配列から自動生成される（本文と構造化データの単一ソース）。サイトマップは `@astrojs/sitemap`（`astro.config.mjs` の `integrations`）が `sitemap-index.xml` を自動生成し、`public/robots.txt` から参照している。OGP/アイコン画像（`public/og.png` / `logo.png` / `apple-touch-icon.png`）の編集用ソース SVG と再生成手順は `design/` にある（`pnpm gen:images`）。

**パスエイリアス**: `@/*` → `src/*`（`tsconfig.json`）。

## スタイリング

- `src/styles/global.css` の `:root` に **デザイントークン**（カラー・角丸・シャドウ・コンテナ幅・フォント）を集約。ブランドカラーは `--color-accent: #6366f1`（サブ `--color-accent-2: #06b6d4`、`--gradient-accent` でグラデーション）。配色変更はこの変数を編集する。
- 透過色は `rgba(var(--color-accent-rgb), α)` で作る（`--color-accent-rgb` / `--color-accent-2-rgb` は同じ色の RGB チャンネル。アクセント色を変えるときは hex と合わせて更新する）。
- **ユーティリティクラス**も global.css に定義: `.btn`（`--primary` / `--ghost`）, `.card`, `.section`（`--soft`）, `.section__header`, `.container`, `.grid--2` / `.grid--3`, `.eyebrow`, `.gradient-text`, `.fade-up`。
- **`.card` と `.fade-up` の併用には既知の落とし穴がある**: 両者は同詳細度（クラス1つ）で `.fade-up` が後方にあるため、`.fade-up` の `transition` ショートハンドが `.card` のそれを上書きし、ホバーの `box-shadow` / `border-color` がトランジションしなくなる（`transition-delay` の段差も残る）。ホバー挙動を正しく効かせたいカードは、`.strength` のようにスコープ CSS 側（詳細度 0,2,0）で枠・余白・transition を持たせて `.fade-up` に勝たせる。
- ページ・コンポーネント固有のスタイルは各 `.astro` の `<style>` ブロック（スコープ CSS）。**`index.astro` のスコープ CSS は同ファイル内の全セクションで共有される**点に注意。セクションをまたいで使う部品は用途中立な名前にしてある（`.card-icon` = Services / Works / Plans のグラデーションアイコン、`.tag-list` = Services / Tech / Works のタグ列。差分は `.service-card__tags` などの併用クラスで持つ）。
- ブランドマーク（PX ロゴ＋社名）は `src/components/Brand.astro`。ヘッダーは `size="md"`、フッターは `size="sm"`（差分はサイズのみ）。

**クライアントサイドの挙動は `index.astro` の `<script>` に集約**:
- `.fade-up` + `IntersectionObserver` によるスクロール出現アニメーション。新しい要素をフェードインさせたいときは `fade-up` クラスを付けるだけでよい（observer が一括監視）。段階表示は各要素に `style="--i:n"` で順番だけ渡し、刻み幅はセクション側で `--fade-step` を上書きして決める（既定 0.1s）。`transition-delay` を直接書かないこと。
- `[data-copy]` 属性のボタンでクリップボードコピー（お問い合わせメールのコピー UI）。

## 編集ガイド

| 変更したい内容 | 対象 |
|---|---|
| Hero の見出し・数字 | `src/pages/index.astro`（Hero セクション内の `hero__stats`） |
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
| OGP / アイコン画像 | `design/*.svg` を編集して `pnpm gen:images`（出力は `public/og.png` / `logo.png` / `apple-touch-icon.png`） |
| グローバルナビ | **`src/data/site.ts` の `siteNav` 配列**（Header / Footer が共有） |
| フッターのレイアウト・コピーライト表記 | `src/components/Footer.astro`（社名・メールの値自体は `src/data/site.ts`） |
| 配色・タイポグラフィ | `src/styles/global.css`（`:root` 変数） |
| LLM 向けサイト概要 | `public/llms.txt`（`index.astro` の各配列と内容が重複するため、サービス・技術スタック・強みを変えたら合わせて更新する） |

**Works（実績）掲載時の制約**: 守秘義務のため、プロジェクトのコードネーム・クライアント名・業界（ドメイン）は記載しない。掲載してよいのは「システム種別・機能・規模感・公開されている技術スタック」まで。

## デプロイ

`pnpm build` で `dist/` に静的ファイルを生成（`compressHTML: true`）。`astro.config.mjs` の `site` は本番ドメイン `'https://promethix-tokyo.com'` に設定済み（canonical / OGP 絶対URL / sitemap / JSON-LD の基準）。JSON-LD 側は `Astro.site` を参照するので、ドメインを変える場合は **`astro.config.mjs` の `site` と `public/robots.txt` の `Sitemap:` 行の2箇所**を更新すればよい。
