import data from '../data/articles.json';
import { validateArticles } from './article-schema.mjs';

export const articles = validateArticles(data)
  .slice()
  .sort((a, b) => b.date.localeCompare(a.date));
export const articlePath = (slug?: string) => (slug ? '/articles/' + slug + '/' : '/articles/');
