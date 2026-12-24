# design/reference — 元デザインの抽出物

ルートに置かれた `Promethix LLC.html`（Claude で作成した "Bundled Page" 形式・約17MB）から、
移植に必要な部分だけを取り出したもの。バンドル本体は巨大なのでリポジトリには含めない（`.gitignore`）。

| ファイル | 中身 |
|---|---|
| `design-markup.html` | ページのマークアップ。スタイルは全て `style="..."` のインライン |
| `design-logic.jsx` | 元の挙動（パーティクル用 GLSL、intro / reveal / cursor / counters / copy） |
| `design-global.css` | グローバルCSSと `@keyframes` |

## 移植先

| 元 | 現在の実装 |
|---|---|
| `VERT` / `FRAG` / `initParticles()` | `src/lib/hero-particles.ts`（GLSL は一字一句そのまま） |
| `runIntro` / `initReveal` / `initCursor` / `initChrome` / `initCounters` / `initCopy` | `src/lib/ui-chrome.ts` |
| インラインスタイル・`@keyframes` | `src/styles/global.css` と `src/pages/index.astro` のスコープCSS |
| 埋め込みフォント（Syne / Zen Kaku Gothic New / Zen Old Mincho） | `src/styles/fonts.css` ＋ `public/fonts/`（作り方は `scripts/subset-fonts.py` の冒頭） |

## 移植時に意図的に変えた点

- `style-hover="..."` は独自属性でブラウザは解釈しないため、実CSSの `:hover` に書き直した
- nav の現在地は inline style ではなく `aria-current="page"` に、コピー結果は `data-state` に変更（配色をCSSへ一元化）
- `max-width: 48ch` → `36em`（`ch` はラテン字幅基準で、和文だと24文字程度しか確保されない）
- 骨色地でコントラスト比が AA 未達だった `#7a7a84`(3.60:1) / `#8a8a92`(2.90:1) / アクセント小文字(3.93:1) を、
  同系で合格する値（`--faint: #6a6a74` = 4.60:1、`--ac-ink: #1b61d8` = 4.71:1）に置換
- 未使用だった `@keyframes rise` / `growX`、初期化されていなかった `data-contact-canvas` は移植していない
- モバイルの nav は元デザインでは単に見切れる作りだったため、既存のドロワー（ハンバーガー）を維持した
