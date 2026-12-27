// サイト全体で共有する単一ソース。Header / Footer / Base / index.astro（本文・JSON-LD）が
// すべてここを参照するため、会社情報やナビ項目の変更はこのファイルだけを編集すればよい。

/** グローバルナビ。href は index.astro の各 <section id> と一致させる（Header と Footer が共有） */
export const siteNav = [
  { href: '#about',    label: '私たち' },
  { href: '#services', label: 'サービス' },
  { href: '#works',    label: '実績' },
  { href: '#tech',     label: '技術' },
  { href: '#process',  label: '進め方' },
  { href: '#faq',      label: 'ご質問' },
  { href: '#company',  label: '会社概要' },
  { href: '#contact',  label: 'お問い合わせ' },
];

/** 会社情報。画面表示と JSON-LD（schema.org）の両方をここから組み立てる */
export const company = {
  legalName: 'Promethix合同会社',
  brandName: 'Promethix LLC',
  email: 'contact@promethix-tokyo.com',
  founder: '山本 翼',
  founded: { iso: '2026-07', label: '2026年7月' },
  businessDescription: 'Webアプリ・業務システムの受託開発',
  address: {
    postalCode: '150-0044',
    region: '東京都',
    locality: '渋谷区',
    street: '円山町5番3号 MIEUX渋谷ビル8階',
  },
} as const;

/** 年数表示（チーム歴・エンジニア歴）の起点。値は「開始年月」だけを持ち、
 *  画面に出る「◯年」は yearsSince() がビルド時の日付から算出する。
 *  毎年書き換える必要はないが、静的サイトなので数字が増えるのは再ビルドしたとき。 */
export const milestones = {
  /** チームとしての活動開始（Promethix 設立以前、同じ会社で開発・運用を始めた時点） */
  teamSince: '2017-08',
  /** 在籍メンバーで最も長いエンジニアのキャリア開始（現在はサイトに表示していない。再掲載するときのために残している） */
  longestCareerSince: '1986-08',
} as const;

/** 'YYYY-MM' から now までの満年数（月未満は切り下げ。実際の年数より多く見せないため） */
export function yearsSince(since: string, now: Date = new Date()): number {
  const [year, month] = since.split('-').map(Number);
  const months = (now.getFullYear() - year) * 12 + (now.getMonth() + 1 - month);
  return Math.max(0, Math.floor(months / 12));
}

/** 「Promethix合同会社 (Promethix LLC)」— 会社概要・コピーライト用の併記表記 */
export const companyFullName = `${company.legalName} (${company.brandName})`;

/** 「〒150-0044 東京都渋谷区円山町5番3号 MIEUX渋谷ビル8階」— 会社概要・Contact の表示用1行表記 */
export const addressLine = `〒${company.address.postalCode} ${company.address.region}${company.address.locality}${company.address.street}`;

/** ゲーム『APOTHEOSIS : THE ETERNAL DUEL』。404 ページ（src/pages/404.astro）を押した先 */
export const gameUrl = 'https://apotheosis-the-eternal-duel.pages.dev/';
