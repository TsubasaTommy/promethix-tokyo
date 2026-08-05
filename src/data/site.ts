// サイト全体で共有する単一ソース。Header / Footer / Base / index.astro（本文・JSON-LD）が
// すべてここを参照するため、会社情報やナビ項目の変更はこのファイルだけを編集すればよい。

/** グローバルナビ。href は index.astro の各 <section id> と一致させる（Header と Footer が共有） */
export const siteNav = [
  { href: '#about',    label: 'About' },
  { href: '#services', label: 'Services' },
  { href: '#works',    label: 'Works' },
  { href: '#tech',     label: 'Tech' },
  { href: '#process',  label: 'Process' },
  { href: '#faq',      label: 'FAQ' },
  { href: '#company',  label: 'Company' },
  { href: '#contact',  label: 'Contact' },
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

/** 「Promethix合同会社 (Promethix LLC)」— 会社概要・コピーライト用の併記表記 */
export const companyFullName = `${company.legalName} (${company.brandName})`;

/** 「〒150-0044 東京都渋谷区円山町5番3号 MIEUX渋谷ビル8階」— 会社概要・Contact の表示用1行表記 */
export const addressLine = `〒${company.address.postalCode} ${company.address.region}${company.address.locality}${company.address.street}`;
