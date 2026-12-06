# design/ — ブランド画像のソース

`public/` に配置している PNG（OGP画像・ロゴ・アイコン）の**編集用ソース SVG**です。
配色を変えたい、コピーを変えたい場合はここの SVG を編集し、下記コマンドで PNG を再生成します。

| ソース | 出力先 | 用途 |
|---|---|---|
| `og.svg` | `public/og.png`（1200×630） | OGP / Twitter Card 画像（`og:image`） |
| `logo.svg` | `public/logo.png`（512×512） | 構造化データ Organization の `logo` |
| `apple-touch-icon.svg` | `public/apple-touch-icon.png`（180×180） | iOS ホーム画面アイコン |

ブラウザのタブのアイコン `public/favicon.svg` は SVG のまま配信しているため、生成の対象外です（直接編集します）。

デザインは本体に合わせています: 瑠璃色の夜（`#0b1030`）の地に、火の色（`#ff8a3d`）の輪と金（`#ffd58a`）の PX。
OGP は Hero と同じく左に明朝の見出し、右に燃える太陽。炎は SVG フィルタ（`feTurbulence` → `feDisplacementMap` / しきい値）で描いています。

## 再生成

SVG を編集したら、リポジトリルートで次を実行して 3枚まとめて再生成します。

```sh
pnpm gen:images
```

実体は `scripts/generate-images.mjs`。SVG→PNG のラスタライズには Astro が依存として持つ `sharp`
（日本語はシステムフォントで描画）を使います。pnpm はトランジティブ依存を hoist しないため、
通常解決に失敗した場合は `node_modules/.pnpm` 配下から自動で解決します（バージョン番号のベタ書きは不要）。

> SVG の `font-family` に `Hiragino Sans` 等のシステムフォントを指定しているため、日本語が正しく描画されます。
> `og.png` を差し替えたら SNS のキャッシュが残るため、X / Facebook / Slack の OGP デバッガで再取得してください。
