// Package versions are pinned in package.json and package-lock.json.
// Generate same-origin webfont assets, including upstream licenses and unicode-range subsets.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const target = path.join(root, 'public', 'assets', 'fonts', 'serif');
const families = [
  { name: 'noto-serif-sc', sheets: ['wght.css'] },
  { name: 'source-serif-4', sheets: ['wght.css', 'wght-italic.css'] },
];

for (const { name, sheets } of families) {
  const source = path.join(root, 'node_modules', '@fontsource-variable', name);
  const dest = path.join(target, name);
  fs.rmSync(dest, { recursive: true, force: true });
  fs.mkdirSync(dest, { recursive: true });
  for (const sheet of sheets) {
    fs.copyFileSync(path.join(source, sheet), path.join(dest, sheet));
  }
  fs.cpSync(path.join(source, 'files'), path.join(dest, 'files'), { recursive: true });
  for (const filename of ['LICENSE', 'LICENSE.txt', 'LICENSE.md', 'OFL.txt', 'README.md']) {
    const license = path.join(source, filename);
    if (fs.existsSync(license)) fs.copyFileSync(license, path.join(dest, filename));
  }
}
