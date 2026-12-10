import { routePath, type SiteLang } from './siteRoutes';

export function brandNavigation(lang: SiteLang, home = false) {
  const zh = lang === 'zh';
  const root = routePath('brand-home', lang);
  return [
    { label: zh ? '主站' : 'Home', href: root },
    { label: zh ? '资源' : 'Resources', href: routePath('resources', lang) },
    { label: zh ? '作品' : 'Projects', href: home ? '#works' : routePath('projects', lang) },
    { label: zh ? '关于' : 'About', href: `${root}#about` },
  ];
}
