import { defineConfig } from 'astro/config';
import mdx from '@astrojs/mdx';
import { studyAliasIntegration } from './scripts/lib/study-aliases.mjs';

export default defineConfig({
  site: 'https://fluxian-lab.github.io',
  base: '/',
  integrations: [mdx(), studyAliasIntegration()],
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
