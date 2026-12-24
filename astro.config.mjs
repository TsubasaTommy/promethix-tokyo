import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://promethix-tokyo.com',
  compressHTML: true,
  // site 設定済みのため sitemap-index.xml / sitemap-0.xml を自動生成（robots.txt から参照）
  integrations: [sitemap({ filter: (page) => !/\/karu/.test(page) })], // 限定公開のゲームは載せない
  build: {
    // 16KB の外部CSSをHTMLにインライン化（単一ページ＝キャッシュ分割の損失ゼロ、render-blocking 解消）
    inlineStylesheets: 'always',
  },
  // フォントは astro:fonts を使わず src/styles/fonts.css で自己ホストしている
  // （Zen Kaku Gothic New / Zen Old Mincho。サイトに出る文字だけのサブセット。実体は public/fonts/）
});
