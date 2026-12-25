/** 常用対数で持っている数を、万・億・兆…で3桁に丸める。無量大数より先は 10 の何乗かで書く */
const UNITS = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極', '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];
export function big(l: number): string {
  if (l < -1) return '0';
  const n = 10 ** l;
  if (l < 3) return n < 10 && n % 1 > 0.05 ? n.toFixed(1) : String(Math.floor(n + 1e-6));
  if (l >= 72) return `10<sup>${Math.floor(l)}</sup>`;
  const u = Math.floor((l + 1e-9) / 4), m = 10 ** (l - u * 4);
  return (m >= 1000 ? Math.floor(m).toLocaleString('ja-JP') : m >= 100 ? m.toFixed(0) : m >= 10 ? m.toFixed(1) : m.toFixed(2)) + UNITS[u];
}
/** そのままの数で持っている数（敵の数など）を、3桁ずつ区切って書く */
export const count = (n: number) => Math.round(n).toLocaleString('ja-JP');
