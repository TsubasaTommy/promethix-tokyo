# 夜空の元データ

背面のステージの星空（`src/lib/stage/sky.ts`）が使う表 `public/stage/stars.bin` の元データ。
会社を設立した2026年7月の満月の夜（29日 23時35分）から翌朝の日の出まで、東京湾から見える空を描く。

## 出典

- **Yale Bright Star Catalogue, 5th Revised Ed.**（Hoffleit & Warren, 1991）。パブリックドメイン。
- `bright-stars.tsv` … そこから 5.0 等より明るい星を抜き出したもの。
  列は HR 番号・名前・赤経と赤緯（J2000、度）・実視等級・B-V 色指数。

星座線は `scripts/generate-stars.mjs` の `FIGURES` に、星の HR 番号で書いてある。

## 再生成

```sh
pnpm gen:stars                           # bright-stars.tsv → public/stage/stars.bin
node scripts/generate-stars.mjs --check  # 検証だけ
```

形式は `scripts/generate-stars.mjs` の冒頭に書いてある（`sky.ts` の `loadStars()` と一致させること）。
星座を増減したら、`sky.ts` の `FIGURE_NAMES` も同じ並びにそろえる。
