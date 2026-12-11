export interface Article { slug: string; title: string; body: string; date: string }
export function validateArticles(data: unknown): Article[];
