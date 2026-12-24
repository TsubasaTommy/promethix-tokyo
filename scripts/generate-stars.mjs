// design/stars/bright-stars.tsv → public/stage/stars.bin（`pnpm gen:stars`）
// 背面の夜空（src/lib/stage/sky.ts）が読む、本物の星と星座線の表を作る。`--check` で出力を検証するだけにする。
//
// 形式（sky.ts の loadStars() と一致させること）: uint16 のリトルエンディアン
//   見出し: 星の数, 線の数, 星座の数, 0
//   星ごと: 赤経（0〜360° を 0〜65535）, 赤緯（-90〜90° を 0〜65535）, 等級と色（上位 8bit = (等級 + 2) × 32、下位 8bit = 色）
//   線ごと: 星の番号, 星の番号, 星座の番号（FIGURES の順）
//
// 元データ: Yale Bright Star Catalogue 5th ed.（出典は design/stars/README.md）
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(root, 'public/stage/stars.bin');

/** 星座線。数字はカタログの HR 番号で、- でつないだ順に結ぶ。並びは sky.ts の FIGURE_NAMES と一致させる */
const FIGURES = {
  オリオン座: ['2061-1790-1852-1903-1948-2061', '1948-2004-1713-1852', '2061-1879-1790'],
  おうし座: ['1910-1457-1412-1346-1373-1409-1791', '1346-1239'],
  ぎょしゃ座: ['1708-2088-2095-1791-1577-1708'],
  ふたご座: ['2891-2697-2473-2286-2216', '2540-2697-2905-2990-2985', '2905-2777-2650-2421', '2777-2763-2484'],
  ペルセウス座: ['834-915-1017-1122-1220-1228-1203-1131', '1017-941-936-921'],
  カシオペヤ座: ['21-168-264-403-542'],
  ケフェウス座: ['8162-8238-8694-8465-8162', '8238-8974-8694'],
  こぐま座: ['424-6789-6322-5903-5563-5735-6116-5903'],
  北斗七星: ['5191-5054-4905-4660-4554-4295-4301-4660'],
  りゅう座: ['4434-4787-5291-5744-5986-6132-6396-6927-7310-6688-6705-6536-6554-6688'],
  はくちょう座: ['7924-7796-7615-7417', '7420-7528-7796-7949-8115'],
  こと座: ['7001-7056-7106-7178-7139-7056'],
  わし座: ['7602-7557-7525', '7557-7377-7570-7710', '7236-7377-7235-7176'],
  いるか座: ['7852-7882-7906-7948-7928-7882'],
  いて座: ['6746-6859-6879-6746', '6913-6859-7039-6913', '7039-7121-7234-7194-7039', '7194-6879'],
  さそり座: ['5984-5953-5944-5928', '5953-6084-6134-6165-6241-6247-6271-6380-6553-6615-6580-6527-6508'],
  やぎ座: ['7754-7776-7936-7980-8204-8260-8322-8278-8167-8075-7754'],
  みずがめ座: ['7950-8232-8414-8518-8559-8597', '8559-8539', '8414-8499-8698-8834', '8698-8679-8709'],
  みなみのうお座: ['8728-8628-8431-8305', '8431-8576-8695-8720-8728'],
  ペガスス座: ['15-8775-8781-39-15', '8781-8634-8450-8308', '8775-8650', '8775-8684'],
  アンドロメダ座: ['15-165-337-603', '337-269-226'],
  おひつじ座: ['617-553-545'],
};

if (process.argv.includes('--check')) {
  const a = new Uint16Array(readFileSync(OUT).buffer.slice(0));
  const [stars, lines, figures] = a;
  const ok = a.length === 4 + (stars + lines) * 3 && figures === Object.keys(FIGURES).length && stars > 1000;
  for (let i = 0; i < lines; i++) {
    const [p, q, f] = a.subarray(4 + stars * 3 + i * 3);
    if (p >= stars || q >= stars || f >= figures) throw new Error(`線 ${i} の番号が範囲の外です`);
  }
  if (!ok) throw new Error('stars.bin の大きさが見出しと合いません');
  console.log(`stars.bin: OK（星 ${stars}・線 ${lines}・星座 ${figures}）`);
  process.exit(0);
}

const rows = readFileSync(resolve(root, 'design/stars/bright-stars.tsv'), 'utf8')
  .trim()
  .split('\n')
  .slice(1)
  .map((line) => {
    const [hr, , ra, dec, mag, bv] = line.split('\t');
    return { hr: Number(hr), ra: Number(ra), dec: Number(dec), mag: Number(mag), bv: bv === '' ? 0.4 : Number(bv) };
  });
const index = new Map(rows.map((r, i) => [r.hr, i]));

const lines = Object.entries(FIGURES).flatMap(([name, chains], figure) =>
  chains.flatMap((chain) => {
    const ids = chain.split('-').map((hr) => {
      const i = index.get(Number(hr));
      if (i === undefined) throw new Error(`${name}: HR ${hr} が表にありません`);
      return i;
    });
    return ids.slice(1).map((id, k) => [ids[k], id, figure]);
  }),
);

const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
const out = new Uint16Array([
  rows.length, lines.length, Object.keys(FIGURES).length, 0,
  ...rows.flatMap((r) => [
    clamp((r.ra / 360) * 65535, 65535),
    clamp(((r.dec + 90) / 180) * 65535, 65535),
    // 色は B-V（-0.3 の青白から 1.9 の赤まで）を 0〜1 に
    clamp((r.mag + 2) * 32, 255) * 256 + clamp(((r.bv + 0.3) / 2.2) * 255, 252),
  ]),
  ...lines.flat(),
]);
writeFileSync(OUT, Buffer.from(out.buffer));
console.log(`stars.bin: 星 ${rows.length}・線 ${lines.length}・星座 ${Object.keys(FIGURES).length}（${(out.byteLength / 1024).toFixed(1)} KB）`);
