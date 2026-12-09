import type { APIRoute } from 'astro';
import { getCollection } from 'astro:content';
import { canonicalRoutes, routePath } from '../lib/siteRoutes';
import { coursePaths } from '../data/courseCatalog';
import projects from '../data/portfolio.json';
import { getStudyMaterials } from '../lib/studyMaterials';
import { resourceTemplates } from '../data/siliconAshesResources';

export const prerender = true;

export const GET: APIRoute = async () => {
  const posts = await getCollection('blog', ({ data }) => !data.draft);
  const lessons = await getCollection('course', ({ data }) => data.kind === 'lesson' || data.kind === 'lab');
  const studyMaterials = getStudyMaterials();
  const entries = (['zh', 'en'] as const).flatMap((lang) => {
    const isZh = lang === 'zh';
    const labels = isZh
      ? { page: '页面', project: '作品', article: '文章', resource: '资源', course: '课程' }
      : { page: 'Page', project: 'Project', article: 'Article', resource: 'Resource', course: 'Course' };
    return [
      ...canonicalRoutes
        .filter((route) => route.kind === 'static' && !projects.some((project) => project.id === route.id))
        .map((route) => ({
          lang,
          title: route[lang].h1,
          href: route[lang].path,
          kind: labels.page,
          description: route.id.replaceAll('-', ' '),
        })),
      ...projects.map((project) => ({
        lang,
        title: project[lang].title,
        href: (isZh ? '' : '/en') + project.path,
        kind: labels.project,
        description: [project[lang].summary, project[lang].method, project[lang].status].join(' · '),
      })),
      ...posts
        .filter((post) => post.data.lang === lang)
        .map((post) => ({
          lang,
          title: post.data.title,
          href: routePath('writing', lang) + post.id + '/',
          kind: labels.article,
          description: [post.data.description, post.data.series, ...(post.data.tags ?? [])].filter(Boolean).join(' · '),
        })),
      {
        lang,
        title: isZh ? '复习资料库' : 'Study archive',
        href: routePath('resources', lang) + '#study-materials',
        kind: labels.resource,
        description: isZh ? '复习笔记 期末考试 下载' : 'Study notes exam revision downloads',
      },
      ...studyMaterials.map((item) => ({
        lang,
        title: item.title,
        href: routePath('resources', lang) + '#study-materials',
        kind: labels.resource,
        description: [item.subject, item.format, item.size].join(' · '),
      })),
      ...resourceTemplates.map((resource) => ({
        lang,
        title: resource[lang].title,
        href: routePath('resources', lang) + resource.slug + '/',
        kind: labels.resource,
        description: resource[lang].summary,
      })),
      {
        lang,
        title: isZh ? 'AI 编程与科研效率' : 'AI programming and research efficiency',
        href: coursePaths[lang] + '/',
        kind: labels.course,
        description: isZh ? '硅基余烬 · 课程' : 'Silicon Embers · Course',
      },
      ...(isZh
        ? lessons.map((lesson) => ({
            lang,
            title: lesson.data.title,
            href: coursePaths.zh + '/' + lesson.id + '/',
            kind: labels.course,
            description: lesson.data.summary,
          }))
        : []),
    ];
  });
  return new Response(JSON.stringify(entries), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
};
