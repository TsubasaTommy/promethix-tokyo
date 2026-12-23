# 網の地球の元データ

背面の火のステージの形 3「網の地球」（`src/lib/stage/`）が引く表 `public/stage/earth-mesh.bin` の元画像。

## 出典

- **Earth at Night**（2012年）— NASA Earth Observatory / NOAA NGDC。パブリックドメイン。
- 取得元: Wikimedia Commons `File:The_earth_at_night.jpg`（原寸 13500×6750 を 2048×1024 に縮小したもの）。

```sh
curl -sL -A 'Mozilla/5.0' -o design/earth/earth-at-night-2048.jpg \
  "https://commons.wikimedia.org/w/thumb.php?f=The_earth_at_night.jpg&w=2048"
```

## 再生成

```sh
pnpm gen:earth                          # 画像 → public/stage/earth-mesh.bin（続けて検証も走る）
node scripts/generate-earth.mjs --check # 検証だけ
```

同じ画像から、旅の地球 `public/stage/earth.webp` も作る（`pnpm gen:globes`。`scripts/generate-globes.mjs`）。

形式・点の数・東京の向きは `scripts/generate-earth.mjs` の冒頭と `src/lib/stage/geo.ts` に書いてある（両方を一致させること）。
