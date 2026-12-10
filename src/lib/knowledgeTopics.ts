import { getCollection } from 'astro:content';
import topics from '../data/knowledge-topics.json';
import projects from '../data/portfolio.json';
import { coursePaths } from '../data/courseCatalog';
import { getStudyMaterials } from './studyMaterials';
import { routePath, type SiteLang } from './siteRoutes';

export interface Topic {
  id: string;
  zh: string;
  en: string;
  aliases: string[];
  projects: string[];
  modules: string[];
  subjects: string[];
}
export type TopicEntry = { title: string; href: string; description: string; kind: 'project' | 'course' | 'resource' };
export const knowledgeTopics: Topic[] = topics;

export function topicPath(id: string, lang: SiteLang) {
  return (lang === 'zh' ? '' : '/en') + '/topics/' + id + '/';
}

export function topicKeywords(projectId: string) {
  return topics
    .filter((topic) => topic.projects.includes(projectId))
    .flatMap((topic) => [topic.zh, topic.en, ...topic.aliases])
    .join(' ');
}

export async function topicEntries(topic: Topic, lang: SiteLang): Promise<TopicEntry[]> {
  const zh = lang === 'zh';
  const lessons = topic.modules.length ? await getCollection('course') : [];
  return [
    ...projects
      .filter((project) => topic.projects.includes(project.id))
      .map(
        (project): TopicEntry => ({
          title: project[lang].title,
          href: (zh ? '' : '/en') + project.path,
          description: project[lang].summary,
          kind: 'project',
        }),
      ),
    ...lessons
      .filter((lesson) => topic.modules.includes(lesson.data.module))
      .sort((a, b) => a.data.order - b.data.order)
      .map(
        (lesson): TopicEntry => ({
          title: lesson.data.title,
          href: coursePaths.zh + '/' + lesson.id + '/',
          description: zh ? lesson.data.summary : 'Chinese-language lesson',
          kind: 'course',
        }),
      ),
    ...getStudyMaterials()
      .filter((item) => topic.subjects.includes(item.subject))
      .map(
        (item): TopicEntry => ({
          title: item.title,
          href: routePath('resources', lang) + '#' + item.id,
          description: [item.subject, item.format, item.size].join(' · '),
          kind: 'resource',
        }),
      ),
  ];
}
