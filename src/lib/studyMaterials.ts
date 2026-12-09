import { readdirSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const root = resolve(process.cwd(), 'public/study-materials');
const supported = new Set(['.pdf', '.docx', '.pptx', '.xlsx', '.txt', '.md', '.zip', '.png', '.jpg', '.jpeg']);

export type StudyMaterial = {
  subject: string;
  title: string;
  href: string;
  format: string;
  size: string;
};

export function getStudyMaterials(): StudyMaterial[] {
  const result: StudyMaterial[] = [];
  const walk = (directory: string, segments: string[]) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(path, [...segments, entry.name]);
        continue;
      }
      const extension = extname(entry.name).toLowerCase();
      if (!entry.isFile() || !supported.has(extension)) continue;
      const bytes = statSync(path).size;
      result.push({
        subject: segments[0] ?? '',
        title: [...segments.slice(1), entry.name.slice(0, -extension.length)].join(' / '),
        href: '/study-materials/' + [...segments, entry.name].map(encodeURIComponent).join('/'),
        format: extension.slice(1).toUpperCase(),
        size: bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB',
      });
    }
  };
  walk(root, []);
  return result.sort((a, b) => a.subject.localeCompare(b.subject, 'zh-CN') || a.title.localeCompare(b.title, 'zh-CN'));
}
