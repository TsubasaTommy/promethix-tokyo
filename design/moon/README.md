# 月の元データ

背面のステージの旅（`src/lib/stage/journey.ts`）で、月の球に貼る画像 `public/stage/moon.webp` の元画像。

## 出典

- **CGI Moon Kit**（<https://svs.gsfc.nasa.gov/4720/>）— NASA's Scientific Visualization Studio。LRO の観測（LROC の色・LOLA の標高）。パブリックドメイン。
- `moon-color.jpg` … `lroc_color_16bit_srgb_4k.tif` を 2600×1300 のグレースケールに縮小したもの。
- `moon-height.jpg` … 標高図（1280×640、8bit）。

## 再生成

```sh
pnpm gen:globes   # design/moon/・design/earth/ の画像 → public/stage/moon.webp / earth.webp
```

形式は `scripts/generate-globes.mjs` の冒頭に書いてある（`journey.ts` と一致させること）。
