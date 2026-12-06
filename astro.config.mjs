import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://promethix-tokyo.com',
  compressHTML: true,
  // site 設定済みのため sitemap-index.xml / sitemap-0.xml を自動生成（robots.txt から参照）
  integrations: [sitemap()],
  build: {
    // 16KB の外部CSSをHTMLにインライン化（単一ページ＝キャッシュ分割の損失ゼロ、render-blocking 解消）
    inlineStylesheets: 'always',
  },
  vite: {
    build: {
      // three.js のチャンク（約550KB / gzip 約140KB）は Base.astro から動的 import で
      // 初回描画後に読むため、500KB の既定値による警告は不要
      chunkSizeWarningLimit: 700,
    },
  },
  // フォントは astro:fonts を使わず public/fonts.css で自己ホストしている
  // （Syne / Zen Kaku Gothic New / Zen Old Mincho の 251 サブセット。実体は public/fonts/）
});
