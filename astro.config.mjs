// @ts-check
import { defineConfig } from 'astro/config';

// SITE_URL and SITE_BASE come from the deploy (GitHub Pages' configure step); the defaults are the
// launch address. The preview on github.io is served under /modelpin.app/.
const site = process.env.SITE_URL || 'https://modelpin.app';
const base = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  build: { format: 'directory', inlineStylesheets: 'never' },
  devToolbar: { enabled: false },
  vite: { build: { assetsInlineLimit: 0 } },
});
