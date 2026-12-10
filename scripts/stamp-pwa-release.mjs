import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Stamp only the build output. A failed build cannot alter the deployed release.
const file = resolve('dist/sw.js');
const meta = JSON.parse(readFileSync('dist/build-meta.json', 'utf8'));
const version = Date.parse(meta.buildTime);
if (!Number.isSafeInteger(version) || version <= 0) throw new Error('Invalid build version');
const source = readFileSync(file, 'utf8');
const stamped = source
  .replace(/const CACHE = 'resume-v\d+';/, `const CACHE = 'resume-v${version}';`)
  .replace(/const RUNTIME = 'fluxian-runtime-v\d+';/, `const RUNTIME = 'fluxian-runtime-v${version}';`);
if (!stamped.includes(`const CACHE = 'resume-v${version}';`) ||
    !stamped.includes(`const RUNTIME = 'fluxian-runtime-v${version}';`)) {
  throw new Error('Could not stamp release-specific caches');
}
writeFileSync(file, stamped);
console.log('[pwa] release cache:', version);
