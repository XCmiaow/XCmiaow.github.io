import { createHash } from 'node:crypto';
import { readdirSync, statSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { extname, join, resolve } from 'node:path';

const root = resolve(process.cwd(), 'public/study-materials');
const supported = new Set(['.pdf', '.docx', '.pptx', '.xlsx', '.txt', '.md', '.zip', '.png', '.jpg', '.jpeg']);

export function getStudyMaterials(directory = root) {
  const result = [];
  const walk = (directory, segments) => {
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
      const relative = [...segments, entry.name];
      result.push({
        id: 'study-' + createHash('sha256').update(relative.join('/')).digest('hex').slice(0, 16),
        subject: segments[0] ?? '',
        title: [...segments.slice(1), entry.name.slice(0, -extension.length)].join(' / '),
        href: '/study-materials/' + [...segments, entry.name].map(encodeURIComponent).join('/'),
        format: extension.slice(1).toUpperCase(),
        size: bytes >= 1024 * 1024 ? (bytes / (1024 * 1024)).toFixed(1) + ' MB' : Math.ceil(bytes / 1024) + ' KB',
      });
    }
  };
  walk(directory, []);
  return result.sort((a, b) => a.subject.localeCompare(b.subject, 'zh-CN') || a.title.localeCompare(b.title, 'zh-CN'));
}

const fixture = mkdtempSync(join(tmpdir(), 'fluxian-study-'));
try {
  mkdirSync(join(fixture, '化工原理'));
  writeFileSync(join(fixture, '化工原理', '干燥 & 衡算.pdf'), '%PDF-1.4\n%%EOF\n');
  writeFileSync(join(fixture, '.private.pdf'), 'not indexed');
  const files = getStudyMaterials(fixture);
  assert.equal(files.length, 1);
  assert.equal(files[0].subject, '化工原理');
  assert.equal(files[0].title, '干燥 & 衡算');
  assert.equal(files[0].format, 'PDF');
  assert.equal(decodeURIComponent(files[0].href), '/study-materials/化工原理/干燥 & 衡算.pdf');
  assert.ok(/^study-[0-9a-f]{16}$/.test(files[0].id));
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
const materials = getStudyMaterials();
writeFileSync(resolve(process.cwd(), 'src/data/study-index.json'), JSON.stringify(materials, null, 2) + '\n');
console.log('Study index generated:', materials.length, 'files; temporary filename/encoding fixture passed.');
