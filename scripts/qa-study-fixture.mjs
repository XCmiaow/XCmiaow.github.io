import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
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
  subjects[0] + '/章节/干燥 & 衡算.pdf',
  subjects[0] + '/第二份.pdf',
  subjects[1] + '/复习（测试）.pdf',
];
const orderPath = path.join(root, 'study-order.json');
const indexPath = path.join(root, 'src/data/study-index.json');
const metaPath = path.join(root, 'public/build-meta.json');
const galleryPath = path.join(root, 'src/data/riverbound.json');
const gallerySlug = 'qa-photo-' + Date.now();
let galleryFile = '', galleryCreated = false;
const restore = [orderPath, indexPath, metaPath, galleryPath].map(p => [p, fs.existsSync(p) ? fs.readFileSync(p) : null]);
const production = path.join(root, 'dist/resources/index.html');
const productionBefore = fs.readFileSync(production);
const productionWorker=fs.readFileSync(path.join(root,'dist/sw.js'));
const productionMeta=fs.readFileSync(path.join(root,'dist/build-meta.json'));
let browser, server;
try {
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setContent('<!doctype html><html><body><h1>Study archive QA fixture</h1><p>Not for publication.</p></body></html>');
  const pdf = await page.pdf({ format: 'A4' });
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
  for (const subject of subjects) fs.mkdirSync(path.join(studyRoot, subject));
  for (const file of paths) {
    fs.mkdirSync(path.dirname(path.join(studyRoot, file)), { recursive: true });
    fs.writeFileSync(path.join(studyRoot, file), pdf);
  }
  const order = JSON.parse(fs.readFileSync(orderPath, 'utf8'));
  order.folders = [subjects[1], subjects[0], ...order.folders];
  order.files = [paths[2], paths[1], paths[0], ...order.files];
  const stableId='study-'+createHash('sha256').update(paths[0]).digest('hex').slice(0,16);
  const oldPath=subjects[0]+'/旧文件名.pdf';
  order.ids={...order.ids,[paths[0]]:stableId};
  order.aliases={...order.aliases,[oldPath]:stableId};
  fs.writeFileSync(orderPath, JSON.stringify(order, null, 2) + '\n');
  await page.setContent('<!doctype html><html><body style="margin:0;background:#829ab1"><div style="width:128px;height:96px;background:#b7a17b"></div></body></html>');
  const photo=await page.screenshot({clip:{x:0,y:0,width:128,height:96}});
  const photoSrc='/assets/riverbound/'+createHash('sha256').update(photo).digest('hex')+'.png';
  galleryFile=path.join(root,'public'+photoSrc);
  fs.mkdirSync(path.dirname(galleryFile),{recursive:true});
  if(!fs.existsSync(galleryFile)){fs.writeFileSync(galleryFile,photo);galleryCreated=true;}
  const gallery=JSON.parse(fs.readFileSync(galleryPath,'utf8'));
  gallery.push({slug:gallerySlug,title:'Isolated photography fixture',date:'2026-01-01',body:'Fixture only; never publish.',photos:[{src:photoSrc,width:128,height:96,alt:'Isolated sample',caption:'Test caption'}]});
  fs.writeFileSync(galleryPath,JSON.stringify(gallery,null,2)+'\n');
  const build = spawnSync('npm', ['run', 'build', '--', '--outDir', output], { cwd: root, stdio: 'inherit', shell: process.platform === 'win32' });
  assert.equal(build.status, 0, 'Isolated study fixture build failed');
  assert.ok(fs.existsSync(path.join(output, 'resources/index.html')), 'Fixture output directory missing');
  assert.ok(fs.readFileSync(production).equals(productionBefore), 'Fixture modified production output');

  const mime = { '.png':'image/png', '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json', '.pdf': 'application/pdf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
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
  const alias=await page.request.get(base+'/study-materials/'+oldPath.split('/').map(encodeURIComponent).join('/'));
  assert.equal(alias.status(),200);
  assert.ok((await alias.body()).equals(pdf),'Historical download URL must serve identical bytes');
  assert.equal(index[2].id,stableId,'Resource retains stable ID');
  const collection=await page.goto(base+'/riverbound/'+gallerySlug+'/',{waitUntil:'load'});
  assert.equal(collection.status(),200);
  assert.equal(await page.locator('.riverbound h1').innerText(),'Isolated photography fixture');
  const galleryImage=page.locator('.photo-sequence img');
  await page.waitForFunction(()=>{const img=document.querySelector('.photo-sequence img');return img?.naturalWidth===128&&img?.naturalHeight===96;});
  assert.equal(await galleryImage.getAttribute('src'),photoSrc);
  const imageResponse=await page.request.get(base+photoSrc);
  assert.ok((await imageResponse.body()).equals(photo),'Published photo differs from locally finished image');
  await page.locator('.photo-sequence a[data-media-viewer]').click();
  await page.locator('#fluxian-media-viewer[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#fluxian-media-viewer').waitFor({state:'hidden'});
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
    await page.locator('[data-study-folder]').selectOption(subjects[0]+'/章节');
    assert.equal(await page.locator('[data-study-file]:visible').count(),1,'Nested folder filter');
    assert.equal(new URL(page.url()).searchParams.get('folder'),subjects[0]+'/章节','Shareable folder filter');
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
  console.log('Isolated resource and Riverbound build: PDF aliases, folder filtering, unchanged finished photo, gallery viewer and mobile layout passed.');
} finally {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
  for (const subject of subjects) fs.rmSync(path.join(studyRoot, subject), { recursive: true, force: true });
  if(galleryCreated)fs.rmSync(galleryFile,{force:true});
  for (const [p, contents] of restore) {
    if (contents) fs.writeFileSync(p, contents);
    else fs.rmSync(p, { force: true });
  }
  fs.rmSync(output, { recursive: true, force: true });
}
assert.ok(fs.readFileSync(production).equals(productionBefore), 'Production resources changed during QA');
assert.ok(fs.readFileSync(path.join(root,'dist/sw.js')).equals(productionWorker),'Fixture changed production PWA worker');
assert.ok(fs.readFileSync(path.join(root,'dist/build-meta.json')).equals(productionMeta),'Fixture changed production release metadata');
assert.ok(!fs.readdirSync(path.join(root, 'dist/study-materials')).some(x => x.startsWith(prefix)), 'Test PDF leaked into release artifact');
assert.ok(!fs.existsSync(path.join(root,'dist/riverbound',gallerySlug)),'Fixture photography page leaked into release artifact');
if(galleryCreated)assert.ok(!fs.existsSync(path.join(root,'dist/assets/riverbound',path.basename(galleryFile))),'Fixture photo leaked into release artifact');
