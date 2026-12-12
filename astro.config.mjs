import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { studyAliasIntegration } from './scripts/lib/study-aliases.mjs';
import { pwaReleaseIntegration } from './scripts/stamp-pwa-release.mjs';

export default defineConfig({
  site: 'https://fluxian-lab.github.io',
  base: '/',
  integrations: [mdx(), studyAliasIntegration(), pwaReleaseIntegration()],
  i18n: {
    defaultLocale: 'zh',
    locales: ['zh', 'en'],
    routing: {
      prefixDefaultLocale: false,
    },
  },
  vite: {
    resolve: {
      preserveSymlinks: true,
    },
  },
});
