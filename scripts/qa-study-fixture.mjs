import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createServer } from 'node:http';
import { spawnSync } from 'node:child_process';
import { chromium } from 'playwright';

const root = process.cwd();
const output = fs.mkdtempSync(path.join(root, '.study-qa-'));
const studyRoot = path.join(root, 'public/study-materials');
const prefix = '__fluxian_qa_' + Date.now();
const subjects = [prefix + ' 甲', prefix + ' 乙'];
const paths = [
  subjects[0] + '/干燥 & 衡算.pdf',
  subjects[0] + '/第二份.pdf',
  subjects[1] + '/复习（测试）.pdf',
];
const orderPath = path.join(root, 'study-order.json');
const indexPath = path.join(root, 'src/data/study-index.json');
const metaPath = path.join(root, 'public/build-meta.json');
const restore = [orderPath, indexPath, metaPath].map(p => [p, fs.existsSync(p) ? fs.readFileSync(p) : null]);
const production = path.join(root, 'dist/resources/index.html');
const productionBefore = fs.readFileSync(production);
let browser, server;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body><h1>Study archive QA fixture</h1><p>Not for publication.</p></body></html>');
  const pdf = await page.pdf({ format: 'A4' });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  for (const subject of subjects) fs.mkdirSync(path.join(studyRoot, subject));
  for (const file of paths) fs.writeFileSync(path.join(studyRoot, file), pdf);
  const order = JSON.parse(fs.readFileSync(orderPath, 'utf8'));
  order.folders = [subjects[1], subjects[0], ...order.folders];
  order.files = [paths[2], paths[1], paths[0], ...order.files];
  fs.writeFileSync(orderPath, JSON.stringify(order, null, 2) + '\n');
  const build = spawnSync('npm', ['run', 'build', '--', '--outDir', output], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  assert.equal(build.status, 0, 'Isolated study fixture build failed');
  assert.ok(fs.existsSync(path.join(output, 'resources/index.html')), 'Fixture output directory missing');
  assert.ok(fs.readFileSync(production).equals(productionBefore), 'Fixture modified production output');

  const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  server = createServer((req, res) => {
    try {
      const pathname = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
      let file = path.resolve(output, '.' + pathname);
      if (!file.startsWith(output + path.sep)) throw Error('Invalid path');
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file) && fs.existsSync(file + '/index.html')) file += '/index.html';
      if (!fs.existsSync(file)) { res.writeHead(404).end(); return; }
      res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port;
  const index = JSON.parse(fs.readFileSync(indexPath, 'utf8')).filter(x => x.subject.startsWith(prefix));
  assert.deepEqual(index.map(x => decodeURIComponent(x.href).slice('/study-materials/'.length)), [paths[2], paths[1], paths[0]], 'Published file/subject ordering');
  for (const locale of ['', '/en']) {
    await page.goto(base + locale + '/resources/', { waitUntil: 'load' });
    await page.locator('[data-study-query]').waitFor({ state: 'visible' });
    await page.locator('[data-study-query]').fill(prefix);
    assert.equal(await page.locator('[data-study-file]:visible').count(), 3, 'Keyword filter');
    const row = page.locator('#' + index[2].id);
    assert.ok(await row.isVisible());
    assert.equal((await row.locator('.file-spec').innerText()).trim(), index[2].format + ' · ' + index[2].size);
    assert.equal(await row.locator('.file-spec').evaluate(el => getComputedStyle(el).whiteSpace), 'nowrap');
    const href = await row.locator('a[download]').getAttribute('href');
    assert.equal(href, index[2].href);
    const response = await page.request.get(base + href);
    assert.equal(response.status(), 200);
    assert.ok(response.headers()['content-type'].includes('application/pdf'));
    assert.ok((await response.body()).equals(pdf), 'Served PDF differs from source');
    const pending = page.waitForEvent('download');
    await row.locator('a[download]').click();
    const downloaded = await pending;
    assert.ok(fs.readFileSync(await downloaded.path()).equals(pdf), 'Browser download differs from source');
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(await row.locator('.file-spec').evaluate(el => el.getClientRects().length), 1, 'Mobile file type and size on one line');
    await page.locator('[data-study-query]').fill('');
    await page.locator('[data-study-subject]').selectOption(subjects[0]);
    assert.equal(await page.locator('[data-study-file]:visible').count(), 2, 'Mobile subject filter');
    assert.equal(new URL(page.url()).searchParams.get('subject'), subjects[0], 'Shareable subject filter');
    await page.reload();
    await page.locator('[data-study-query]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-study-subject]').inputValue(), subjects[0], 'Subject restored from URL');
    assert.equal(await page.locator('[data-study-file]:visible').count(), 2, 'Reload restores filter');
    await page.goto(base + locale + '/resources/?q=nonmatching#' + index[0].id, { waitUntil: 'load' });
    await page.locator('[data-study-query]').waitFor({ state: 'visible' });
    assert.ok(await page.locator('#' + index[0].id).isVisible(), 'Direct resource link reveals target');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), 'Mobile resource overflow');
    await page.setViewportSize({ width: 1440, height: 900 });
  }
  console.log('Isolated non-empty study archive: real PDF, UTF-8 paths, sorting, filtering, browser download and mobile layout passed.');
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  for (const subject of subjects) fs.rmSync(path.join(studyRoot, subject), { recursive: true, force: true });
  for (const [p, contents] of restore) {
    if (contents) fs.writeFileSync(p, contents);
    else fs.rmSync(p, { force: true });
  }
  fs.rmSync(output, { recursive: true, force: true });
}
assert.ok(fs.readFileSync(production).equals(productionBefore), 'Production resources changed during QA');
assert.ok(!fs.readdirSync(path.join(root, 'dist/study-materials')).some(x => x.startsWith(prefix)), 'Test PDF leaked into release artifact');
