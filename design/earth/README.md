# 夜の地球の元データ

背面のステージの旅（`src/lib/stage/journey.ts`）で、地球の球に貼る画像 `public/stage/earth.webp` の元画像。

## 出典

- **Earth at Night**（2012年）— NASA Earth Observatory / NOAA NGDC。パブリックドメイン。
- 取得元: Wikimedia Commons `File:The_earth_at_night.jpg`（原寸 13500×6750 を 2048×1024 に縮小したもの）。

```sh
curl -sL -A 'Mozilla/5.0' -o design/earth/earth-at-night-2048.jpg \
  "https://commons.wikimedia.org/w/thumb.php?f=The_earth_at_night.jpg&w=2048"
```

## 再生成

```sh
pnpm gen:globes   # design/moon/・design/earth/ の画像 → public/stage/moon.webp / earth.webp
```

形式は `scripts/generate-globes.mjs` の冒頭に書いてある（`journey.ts` と一致させること）。
