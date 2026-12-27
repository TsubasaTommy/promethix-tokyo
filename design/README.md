# design/ — ブランド画像のソース

`public/` に置いている OGP 画像・ロゴ・アイコンの**元データ**です。`public/` の画像は直接編集せず、ここを直して作り直します。

| ソース | 出力先 | 用途 |
|---|---|---|
| `og.html` | `public/og.jpg`（1200×630） | OGP / Twitter Card 画像（`og:image`） |
| `logo.html` | `public/logo.png`（512×512） | 構造化データ Organization の `logo` |
| `icon.svg` | `public/favicon.svg`（角丸） | ブラウザのタブのアイコン |
| 同上 | `public/favicon.ico`（16・32・48） | SVG のアイコンに対応していないブラウザ用 |
| 同上 | `public/apple-touch-icon.png`（180×180） | iOS のホーム画面のアイコン |

## デザイン

- **アイコン**: 満月を背にした帆船。マストと、風をはらんだ一枚帆が、社名の頭文字「P」になっている。船尾の灯だけが火の色（`#ff8a3d`）。
- **ロゴ**: 同じ月と船の下の海に、本体と同じ明朝で社名を置く。
- **OGP**: 絵は描き起こさず、本体の背面のステージ（月夜の海）をそのまま撮り、Hero と同じ縦書きの見出しを重ねる。
  正方形に切り抜かれても、月と船と光の道が残る。

`moon/`・`earth/`・`stars/` は、背面のステージが使う画像と星空の元データです（それぞれの README を参照）。
`404/` は、404 ページの絵・金文字・映像の作り方です。

## 再生成

```sh
pnpm build       # OGP はビルド済みのトップページを撮るので、先にビルドする
pnpm gen:images
pnpm build       # 作り直した画像を dist/ に入れる
```

実体は `scripts/generate-images.mjs`。ロゴと OGP は手元の Google Chrome（`scripts/chrome.mjs` が起動する。別の場所にあるときは環境変数 `CHROME_PATH`）で描き、
縮小と圧縮には Astro が依存として持つ `sharp` を使います。

> SNS は OGP 画像をしばらくキャッシュします。`og.jpg` を差し替えたら、Facebook などの共有デバッガで取得し直してください。
