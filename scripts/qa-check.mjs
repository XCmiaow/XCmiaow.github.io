import { chromium } from 'playwright';
import {
  containsEncodingCorruption,
  courseRoutes,
  hasFragmentTarget,
  localUrl,
  normalizePathname,
  pdfPageCount,
  previewBase,
  printRoutes,
  staticRouteLocales,
  withPreview,
} from './lib/contracts.mjs';

const SITE_URL = 'https://XCmiaow.github.io';
const failures = [];
const routeResults = [];
const requestCache = new Map();
const printRouteIds = new Set(['resume-onepage', 'resume-academic', 'resume-career']);

function fail(message) {
  failures.push(message);
}

async function requestStatus(page, url) {
  const key = `${url.origin}${url.pathname}${url.search}`;
  if (!requestCache.has(key)) {
    requestCache.set(
      key,
      page.request
        .get(key, { failOnStatusCode: false, timeout: 8000 })
        .then((response) => response.status())
        .catch(() => 0),
    );
  }
  return requestCache.get(key);
}

async function checkLinks(page, route) {
  const links = await page.locator('a[href]').evaluateAll((anchors) =>
    anchors.map((anchor) => ({
      href: anchor.href,
      target: anchor.getAttribute('target') || '',
      rel: anchor.getAttribute('rel') || '',
    })),
  );

  for (const link of links) {
    if (link.target === '_blank' && (!/\bnoopener\b/i.test(link.rel) || !/\bnoreferrer\b/i.test(link.rel))) {
      fail(`${route}: target="_blank" link lacks noopener noreferrer (${link.href})`);
    }
    const url = localUrl(link.href);
    if (!url) continue;
    const status = await requestStatus(page, url);
    if (status >= 400 || status === 0) fail(`${route}: broken local link ${url.pathname} returned ${status}`);
    if (url.hash && !hasFragmentTarget(url)) fail(`${route}: missing fragment target ${url.pathname}${url.hash}`);
  }
}

async function checkMetadataAndShell(page, route) {
  const canonicalLinks = await page
    .locator('link[rel="canonical"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href')));
  if (canonicalLinks.length !== 1) fail(`${route.path}: expected one canonical link, found ${canonicalLinks.length}`);

  const expectedCanonical = new URL(route.path, SITE_URL).toString();
  const samePublicUrl = (actual, expected) => {
    if (!actual) return false;
    const actualUrl = new URL(actual);
    const expectedUrl = new URL(expected);
    return (
      actualUrl.origin.toLowerCase() === expectedUrl.origin.toLowerCase() &&
      normalizePathname(actualUrl) === normalizePathname(expectedUrl)
    );
  };
  if (route.canonical && !samePublicUrl(canonicalLinks[0], expectedCanonical)) {
    fail(`${route.path}: canonical is ${canonicalLinks[0]}; expected ${expectedCanonical}`);
  }
  if (!route.canonical && samePublicUrl(canonicalLinks[0], expectedCanonical)) {
    fail(`${route.path}: compatibility page must canonicalize to its maintained destination`);
  }

  const alternates = await page
    .locator('link[rel="alternate"][hreflang]')
    .evaluateAll((links) =>
      links.map((link) => ({ lang: link.getAttribute('hreflang'), href: link.getAttribute('href') })),
    );
  for (const lang of [route.lang, route.alternateLang]) {
    if (alternates.filter((alternate) => alternate.lang === lang).length !== 1) {
      fail(`${route.path}: expected one ${lang} alternate link`);
    }
  }
  if (route.canonical) {
    const expectedAlternate = new URL(route.alternatePath, SITE_URL).toString();
    if (!alternates.some(({ lang, href }) => lang === route.alternateLang && samePublicUrl(href, expectedAlternate))) {
      fail(`${route.path}: ${route.alternateLang} alternate does not match ${expectedAlternate}`);
    }
  }

  for (const [selector, label] of [
    ['script[data-theme-init]', 'theme initializer'],
    ['script[data-pwa-runtime]', 'PWA runtime'],
    ['link[rel="manifest"]', 'manifest link'],
  ]) {
    const count = await page.locator(selector).count();
    if (count !== 1) fail(`${route.path}: expected one ${label}, found ${count}`);
  }

  if (printRouteIds.has(route.id)) {
    if ((await page.locator('.gravity-background[data-gravity-profile="resume"]').count()) !== 1) {
      fail(`${route.path}: expected a shared background for the screen preview`);
    }
  }
  const brandShell = route.domain !== 'resume';
  const navSelector = '.sa-nav';
  const footerSelector = brandShell ? '.sa-footer' : 'footer[role="contentinfo"]';
  if ((await page.locator('.gravity-background').count()) !== 1) fail(`${route.path}: expected one shared gravity scene`);
  const navCount = await page.locator(navSelector).count();
  const footerCount = await page.locator(footerSelector).count();
  if (footerCount === 1 && /silicon[-\s]?embers|硅基余烬/i.test(await page.locator(footerSelector).innerText())) {
    fail(`${route.path}: legacy brand remains in public footer`);
  }
  if (navCount !== 1) fail(`${route.path}: expected one shared navigation, found ${navCount}`);
  if (navCount === 1) {
    const header = page.locator(navSelector);
    if (await header.evaluate((el) => !['none', 'normal'].includes(getComputedStyle(el, '::after').content)))
      fail(`${route.path}: redundant masthead underline remains`);
    const primaryLabels = await header.locator('.primary-nav .primary-link').allTextContents();
    const expected = route.lang === 'zh' ? ['主站', '资源', '作品'] : ['Home', 'Resources', 'Projects'];
    const labels = await header.locator('.primary-nav .primary-link').allInnerTexts();
    if (primaryLabels.length !== 3 || labels.some((label, index) => label.trim() !== expected[index]))
      fail(`${route.path}: primary navigation differs from home: ${labels.join(', ')}`);
    if (await header.locator('.secondary-toggle, .secondary-nav, #menuToggle, #navLinks').count())
      fail(`${route.path}: legacy secondary navigation remains`);
    if ((await header.locator('nav a').filter({ hasText: /^\s*(主站|Home)\s*$/ }).count()) !== 1)
      fail(`${route.path}: expected a labeled home navigation entry`);
    const controls = await header.locator('.fx-header-tools').evaluate((el) => {
      const theme = el.querySelector('[data-theme-toggle]');
      const search = el.querySelector('[data-command-open]');
      return !!theme && !!search && !!(theme.compareDocumentPosition(search) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    if (!controls) fail(`${route.path}: search must follow the theme switch`);
  }
  if (footerCount !== 1) fail(`${route.path}: expected one shared footer, found ${footerCount}`);
  else {
    const copyright = await page.locator(footerSelector + ' .footer-note').evaluate((el) => {
      const style = getComputedStyle(el);
      return { centered: style.textAlign === 'center', size: parseFloat(style.fontSize) };
    });
    if (!copyright.centered || copyright.size < 16) fail(`${route.path}: copyright is not enlarged and centered`);
  }
}

async function checkRoute(page, route) {
  const response = await page.goto(`${previewBase}${route.path}`, { waitUntil: 'load' });
  await page.waitForTimeout(120);
  const status = response?.status() ?? 0;
  const h1 = await page
    .locator('h1')
    .first()
    .innerText()
    .catch(() => '');
  const bodyText = await page
    .locator('body')
    .innerText()
    .catch(() => '');
  const brokenImages = await page
    .locator('img')
    .evaluateAll((images) =>
      images
        .filter((image) => image.complete && image.naturalWidth === 0)
        .map((image) => image.currentSrc || image.src),
    );
  routeResults.push({ route: route.path, status, h1: h1.trim(), brokenImages: brokenImages.length });
  if (status >= 400 || status === 0) fail(`${route.path}: returned HTTP ${status}`);
  if (!h1.trim()) fail(`${route.path}: visible h1 is missing`);
  if (bodyText.trim().length < 80) fail(`${route.path}: rendered too little text`);
  if (containsEncodingCorruption(bodyText)) fail(`${route.path}: rendered text contains an encoding corruption marker`);
  brokenImages.forEach((source) => fail(`${route.path}: broken image ${source}`));
  await checkMetadataAndShell(page, route);
  if ((route.id === 'brand-home' || route.id === 'profile' || route.id === 'resources') && route.lang === 'zh') {
    const typography = await page.evaluate(async () => {
      const [latin, italic, chinese] = await Promise.all([
        document.fonts.load('400 16px "Source Serif 4 Variable"', 'FLUXIAN'),
        document.fonts.load('italic 400 16px "Source Serif 4 Variable"', 'We must know.'),
        document.fonts.load('400 16px "Noto Serif SC Variable"', '浔川'),
      ]);
      return {
        latin: latin.some((face) => face.status === 'loaded'),
        italic: italic.some((face) => face.status === 'loaded'),
        chinese: chinese.some((face) => face.status === 'loaded'),
        body: getComputedStyle(document.body).fontFamily,
      };
    });
    if (!typography.latin || !typography.italic || !typography.chinese || !typography.body.includes('Source Serif 4 Variable')) {
      fail(`${route.path}: self-hosted serif fonts did not load: ${JSON.stringify(typography)}`);
    }
  }
  if (route.id === 'brand-home' && (await page.locator('.motto blockquote').innerText()) !== 'We must know. We shall know.') {
    fail(`${route.path}: the motto must be on one line`);
  }
  if (route.id === 'brand-home' && !(await page.locator('.motto figcaption').innerText()).includes('David Hilbert')) {
    fail(`${route.path}: motto lacks author attribution`);
  }
  await checkLinks(page, route.path);
}

async function checkXml(page) {
  for (const route of ['/sitemap.xml']) {
    const response = await page.request.get(`${previewBase}${route}`, { failOnStatusCode: false });
    const body = await response.text();
    if (!response.ok()) fail(`${route}: returned HTTP ${response.status()}`);
    if (!(response.headers()['content-type'] || '').includes('xml')) fail(`${route}: content type is not XML`);
    if (containsEncodingCorruption(body)) fail(`${route}: contains an encoding corruption marker`);
    if (route === '/sitemap.xml') {
      if (!/<urlset\b[\s\S]*<url>/i.test(body)) fail(`${route}: missing urlset/url structure`);
      for (const path of ['https://xcmiaow.github.io/', '/profile', '/silicon-ashes/courses/ai-research-efficiency/']) {
        if (!body.toLowerCase().includes(path.toLowerCase())) fail(`${route}: missing required location ${path}`);
      }
    } else {
      if (!/<rss\b[\s\S]*<channel>[\s\S]*<item>/i.test(body)) fail(`${route}: missing rss/channel/item structure`);
    }
  }
}

async function checkStudyManager(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  const errors = [];
  const initialHead = 'a'.repeat(40), unrelatedHead = 'b'.repeat(40), publishedHead = 'c'.repeat(40);
  const initialTree = 'd'.repeat(40), unrelatedTree = 'e'.repeat(40), publishedTree = 'f'.repeat(40);
  let head = initialHead, currentTree = initialTree, writes = 0, patches = 0, rejectWrite = true;
  let entries = [], pendingEntries = [], order = '', validAuth = false;
  const blobs = new Map();
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('https://api.github.com/**', async (route) => {
    const request = route.request(), url = new URL(request.url()), path = url.pathname, method = request.method();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, POST, PATCH, OPTIONS' };
    const reply = (body, status = 200) => route.fulfill({ status, headers, json: body });
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers });
    if (path === '/user') return validAuth ? reply({ login: 'XCmiaow' }) : reply({}, 401);
    if (path === '/repos/XCmiaow/XCmiaow.github.io') return reply({ permissions: { push: true } });
    if (method === 'GET' && path.endsWith('/git/ref/heads/main')) return reply({ object: { sha: head } });
    if (method === 'GET' && path.includes('/git/commits/')) return reply({ tree: { sha: currentTree } });
    if (method === 'GET' && path.includes('/git/trees/')) return reply({ truncated: false, tree: entries });
    if (method === 'GET' && path.endsWith('/git/blobs/' + '7'.repeat(40))) return reply({ content: Buffer.from(JSON.stringify([{id:'mock-project',path:'/mock',group:'research',zh:{title:'测试项目',summary:'原始内容'},en:{title:'Mock project',summary:'Original'}}])).toString('base64') });
    if (method === 'GET' && path.includes('/git/blobs/')) return reply({ content: Buffer.from(order).toString('base64') });
    if (path.includes('/actions/runs')) return reply({ workflow_runs: [] });
    if (method === 'GET' && path.endsWith('/commits')) return reply([{sha: publishedHead, commit: { message: 'Mock study revision', committer: { date: '2026-12-09T00:00:00Z' }}}]);
    writes++;
    if (rejectWrite) return reply({}, 403);
    const data = request.postDataJSON();
    if (method === 'POST' && path.endsWith('/git/blobs')) {
      const sha = (blobs.size + 1).toString(16).padStart(40, '0');
      blobs.set(sha, Buffer.from(data.content, 'base64'));
      return reply({ sha }, 201);
    }
    if (method === 'POST' && path.endsWith('/git/trees')) {
      if (data.base_tree !== unrelatedTree) fail('Study manager did not rebase onto unrelated remote changes');
      pendingEntries = data.tree;
      return reply({ sha: publishedTree }, 201);
    }
    if (method === 'POST' && path.endsWith('/git/commits')) {
      if (data.parents[0] !== unrelatedHead) fail('Study manager used a stale commit parent');
      return reply({ sha: publishedHead }, 201);
    }
    if (method === 'PATCH' && path.endsWith('/git/refs/heads/main')) {
      if (data.force !== false || data.sha !== publishedHead) fail('Study manager used unsafe ref update');
      patches++;
      head = publishedHead;
      currentTree = publishedTree;
      entries = pendingEntries.filter(x => x.sha !== null).map(x => {
        if (x.path === 'study-order.json') {
          order = x.content;
          return { path: x.path, type: 'blob', sha: '9'.repeat(40) };
        }
        return { path: x.path, type: 'blob', sha: x.sha, size: blobs.get(x.sha)?.length || 0 };
      });
      // Simulate a successful server write whose response was lost.
      return route.abort('failed');
    }
    return reply({}, 400);
  });
  try {
    await page.goto(previewBase + '/admin/resources/', { waitUntil: 'load' });
    const themeToggle = page.locator('#theme-toggle');
    if (!(await themeToggle.isVisible())) fail('Study manager missing shared theme control');
    const root = page.locator('html');
    if ((await root.getAttribute('data-theme')) !== 'dark') fail('Study manager should default to dark');
    const font = await page.locator('.manager-wordmark').evaluate(el => getComputedStyle(el).fontFamily);
    if (!font.includes('IBM Plex Mono')) fail('Study manager wordmark uses a different font');
    await themeToggle.click();
    if ((await root.getAttribute('data-theme')) === 'dark') fail('Study manager light theme failed');
    await page.reload();
    if ((await root.getAttribute('data-theme')) === 'dark') fail('Study manager theme preference did not persist');
    await themeToggle.click();
    if ((await root.getAttribute('data-theme')) !== 'dark') fail('Study manager dark theme failed');
    await page.locator('#token').fill('mock-invalid-token');
    await page.locator('#connect-button').click();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('401'));
    if (await page.locator('#workspace').isVisible()) fail('Invalid authorization opened the manager');
    validAuth = true;
    const connect = async () => {
      await page.locator('#token').fill('mock-test-token');
      await page.locator('#connect-button').click();
      await page.locator('#workspace').waitFor({ state: 'visible' });
    };
    await connect();
    if (await page.locator('#token').inputValue()) fail('Study manager retained token in input');
    await page.locator('#new-course').click();
    await page.locator('#edit-value').fill('临时测试科目');
    await page.locator('#edit-form button.primary').click();
    await page.locator('#files').setInputFiles({ name: '测试.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF') });
    await page.locator('#file-list .file-row').waitFor();
    await page.evaluate(() => {
      const data = new DataTransfer();
      data.items.add(new File(['%PDF-1.4\n%%EOF'], '粘贴测试.pdf', { type: 'application/pdf' }));
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    });
    await page.locator('#file-list .file-row').nth(1).waitFor();
    const originalNames = await page.locator('#file-list .file-copy strong').allTextContents();
    page.once('dialog', dialog => dialog.accept());
    const chooser = page.waitForEvent('filechooser');
    await page.locator('#file-list .file-row').first().getByRole('button', { name: '替换', exact: true }).click();
    await (await chooser).setFiles({ name: '新版文件.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%replacement\n%%EOF') });
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('原下载地址不变'));
    if (JSON.stringify(await page.locator('#file-list .file-copy strong').allTextContents()) !== JSON.stringify(originalNames)) fail('Replacement changed public filename');
    await page.locator('#undo').click();
    await page.locator('#undo').click();
    if ((await page.locator('#file-list .file-row').count()) !== 1) fail('Study manager undo failed');
    await page.locator('#redo').click();
    if ((await page.locator('#file-list .file-row').count()) !== 2) fail('Study manager redo failed');
    await page.locator('#all').check();
    await page.locator('#delete-selected').click();
    if (await page.locator('#file-list .file-row').count()) fail('Study manager batch deletion failed');
    await page.locator('#undo').click();
    await page.waitForFunction(() => document.querySelector('#draft-status').textContent.includes('草稿已保存'));
    if (writes) fail('Study manager wrote remotely before confirmation');
    page.once('dialog', dialog => dialog.accept());
    await page.reload();
    await connect();
    if ((await page.locator('#file-list .file-row').count()) !== 2) fail('Study manager failed to restore uploaded files');
    const review = async () => {
      await page.locator('#publish').click();
      if (!(await page.locator('#confirm-publish').isDisabled())) fail('Study manager publishes without approval');
      await page.locator('#approved').check();
      await page.locator('#confirm-publish').click();
    };
    await review();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('403'));
    if ((await page.locator('#file-list .file-row').count()) !== 2) fail('Failed upload lost draft files');
    rejectWrite = false;
    head = unrelatedHead;
    currentTree = unrelatedTree;
    await review();
    await page.waitForFunction(() => document.querySelector('#status').textContent.includes('提交成功'));
    if (patches !== 1 || blobs.size !== 2 || ![...blobs.values()].every(b => b.subarray(0, 5).toString() === '%PDF-')) {
      fail('Study manager failed to publish exact files once');
    }
    if (!(await page.locator('#publish').isDisabled())) fail('Study manager retained dirty state after successful commit');
    const historyRow = page.locator('#file-list .file-row').first();
    await historyRow.getByRole('button', { name: '历史', exact: true }).click();
    await page.locator('#history-list .history-row').first().waitFor();
    await page.locator('#close-history').click();
    const beforeStudioWrites = writes;
    entries.push({path:'src/data/portfolio.json',type:'blob',sha:'7'.repeat(40)});
    await page.locator('#open-content').click();
    await page.locator('#studio-fields textarea').first().waitFor();
    await page.locator('#studio-fields textarea').first().fill('A local project draft only.');
    await page.waitForFunction(() => document.querySelector('#studio-status').textContent.includes('草稿已保存'));
    await page.locator('#close-studio').click();
    await page.locator('#open-content').click();
    await page.locator('#studio-fields textarea').first().waitFor();
    if ((await page.locator('#studio-fields textarea').first().inputValue()) !== 'A local project draft only.') fail('Project draft was not restored');
    if (writes !== beforeStudioWrites) fail('Content studio wrote before publish confirmation');
    await page.locator('#close-studio').click();
    for (const width of [320, 390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)) fail('Study manager overflow at ' + width);
    }
    if (errors.length) fail('Study manager browser errors: ' + errors.join('; '));
  } finally {
    await page.close({ runBeforeUnload: false });
  }
}

async function checkLearningSpace(page) {
  await page.goto(previewBase + '/research/bioisosteres', { waitUntil: 'load' });
  if ((await page.locator('.related-projects a[href="/research/cellulose-cof"]').count()) !== 1)
    fail('Expected curated project relationship');
  await page.goto(previewBase + '/research/cellulose-cof', { waitUntil: 'load' });
  if ((await page.locator('.related-projects a[href="/research/bioisosteres"]').count()) !== 1)
    fail('Expected reciprocal project relationship');
  await page.goto(previewBase + '/research/bioisosteres', { waitUntil: 'load' });
  await page.locator('[data-display-open]').first().click();
  await page.locator('[data-local-library] summary').click();
  const favorite = page.locator('[data-library-current]');
  await favorite.waitFor({ state: 'visible' });
  if ((await favorite.getAttribute('aria-pressed')) !== 'true') await favorite.click();
  if ((await favorite.getAttribute('aria-pressed')) !== 'true') fail('Project favorite did not persist');
  await page.locator('[data-display-reset]').click();
  if ((await favorite.getAttribute('aria-pressed')) !== 'true') fail('Display reset erased favorites');
  await page.keyboard.press('Escape');
  await page.goto(previewBase + '/resources/', { waitUntil: 'load' });
  await page.locator('[data-display-open]').first().click();
  await page.locator('[data-local-library] summary').click();
  const saved = page.locator('[data-library-favorites] a[href="/research/bioisosteres"]');
  if ((await saved.count()) !== 1) fail('Project favorite missing on another page');
  await page.locator('[data-library-clear]').click();
  if (await page.locator('[data-library-history] a').count()) fail('Recent visits did not clear');
  if ((await saved.count()) !== 1) fail('Clearing history removed favorites');
  await page.locator('[data-library-favorites] li').filter({ has: page.locator('a[href="/research/bioisosteres"]') }).locator('button').click();
  if (await saved.count()) fail('Favorite removal failed');
  await page.locator('[data-local-backup] summary').click();
  const file = page.locator('[data-backup-file]');
  const bad = {
    format: 'fluxian-local-v1',
    preferences: { 'resume-theme': 'light' },
    favorites: [{ href: '/admin/', title: 'Invalid', time: 1 }],
  };
  await file.setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(bad)) });
  await page.waitForFunction(() => document.querySelector('[data-backup-status]')?.textContent.includes('未修改任何数据'));
  if (await page.locator('[data-backup-confirm]').isVisible()) fail('Invalid backup offered confirmation');
  const good = {
    format: 'fluxian-local-v1',
    preferences: { 'fluxian-motion': 'off' },
    favorites: [{ href: '/research/bioisosteres', title: 'Research fixture', time: 1 }],
  };
  await file.setInputFiles({ name: 'good.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(good)) });
  await page.locator('[data-backup-confirm]').click();
  if ((await page.locator('[data-display-motion]').inputValue()) !== 'off') fail('Imported preference was not applied');
  if ((await saved.count()) !== 1) fail('Imported favorite missing');
  await page.locator('[data-library-favorites] li').filter({ has: page.locator('a[href="/research/bioisosteres"]') }).locator('button').click();
  await page.locator('[data-display-reset]').click();
  await page.locator('[data-pwa-install] summary').click();
  if (!(await page.locator('[data-pwa-install-status]').isVisible())) fail('Install guidance unavailable');
  await page.keyboard.press('Escape');
}

async function checkStudyLibrary(page) {
  for (const prefix of ['', '/en']) {
    await page.goto(previewBase + prefix + '/', { waitUntil: 'load' });
    const entry = page.locator('#learning a').filter({ hasText: prefix ? 'Study archive' : '复习资料库' });
    if ((await entry.count()) !== 1) fail(prefix + ': study archive entry missing');
    await entry.click();
    await page.locator('#study-materials').waitFor();
    if ((await page.locator('main h1').count()) !== 1 || (await page.locator('.resource-groups, .resource-row').count())) fail('Resource page contains obsolete sections');
    if (new URL(page.url()).pathname.replace(/\/$/, '') !== prefix + '/resources') fail('Study archive must open /resources');
    await page.locator('[data-study-query]').waitFor({ state: 'visible' });
    const personal = page.locator('.sa-footer [data-personal-wechat]');
    if ((await personal.count()) !== 1) fail('Study archive must expose one personal WeChat contact');
    await personal.click();
    await page.locator('#study-wechat[open]').waitFor();
    await page.waitForFunction(() => {
      const img = document.querySelector('#study-wechat img');
      return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
    });
    if (await page.locator('#study-support[open]').count()) fail('Personal WeChat opened the support dialog');
    await page.keyboard.press('Escape');
    await page.locator('#study-wechat').waitFor({ state: 'hidden' });
    const support = page.locator('.sa-footer [data-support-open]');
    if ((await support.count()) !== 1) fail('Study archive must expose one voluntary support link');
    await support.click();
    await page.locator('#study-support[open]').waitFor();
    const qrLoaded = await page.locator('#study-support img').evaluate((img) => img.complete && img.naturalWidth > 0);
    if (!qrLoaded) {
      await page.waitForFunction(() => {
        const img = document.querySelector('#study-support img');
        return img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0;
      });
    }
    await page.keyboard.press('Escape');
    await page.locator('#study-support').waitFor({ state: 'hidden' });
    const total = await page.locator('[data-study-file]').count();
    await page.locator('[data-study-query]').fill('___fluxian_no_match___');
    if (await page.locator('[data-study-file]:visible').count()) fail('Study search failed to filter');
    await page.locator('[data-study-reset]').click();
    if ((await page.locator('[data-study-file]:visible').count()) !== total) fail('Study filter reset failed');
    for (const link of await page.locator('#study-materials a[download]').all()) {
      const href = await link.getAttribute('href');
      if (!href) {
        fail('Study file has no download URL');
        continue;
      }
      const response = await page.request.get(previewBase + href);
      if (!response.ok() || !((await response.body()).length)) fail('Broken study material: ' + href);
      if (/\.pdf$/i.test(href) && !(await response.body()).subarray(0, 5).equals(Buffer.from('%PDF-'))) {
        fail('Study PDF response is not a PDF: ' + href);
      }
    }
  }
}

async function checkCourse(page) {
  await page.goto(previewBase + '/', { waitUntil: 'load' });
  const courseHref = await page.locator('#learning a[href="/silicon-ashes/courses/ai-research-efficiency/"]').first().getAttribute('href');
  if (normalizePathname(courseHref || '/') !== normalizePathname(courseRoutes[0])) {
    fail(`Course CTA points to ${courseHref}; expected ${courseRoutes[0]}`);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of courseRoutes) {
    const response = await page.goto(`${previewBase}${route}`, { waitUntil: 'load' });
    const shellCount = await page.locator('.course-program').count();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (!response?.ok()) fail(`${route}: course route returned HTTP ${response?.status() ?? 0}`);
    if (shellCount !== 1) fail(`${route}: expected one unified course shell, found ${shellCount}`);
    if (overflow) fail(`${route}: course shell overflows at 390px`);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
}

async function checkInPlaceContacts(page) {
  for (const route of ['/', '/en/', '/resources/?q=PDF', '/en/resources/?q=PDF', '/profile', '/en/profile', '/research/bioisosteres', '/silicon-ashes/courses/ai-research-efficiency/']) {
    await page.goto(previewBase + route, { waitUntil: 'load' });
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const triggers = page.locator('.sidebar-contact [data-contact-dialog], .sa-footer [data-contact-dialog], .profile-card-copy [data-contact-dialog]');
      if (await triggers.count() < 5) fail(route + ': missing shared contact buttons');
      for (const trigger of await triggers.all()) {
        const id = await trigger.getAttribute('data-contact-dialog');
        const before = page.url();
        await trigger.scrollIntoViewIfNeeded();
        const position = await page.evaluate(() => scrollY);
        const tabs = page.context().pages().length;
        await trigger.click();
        await page.locator('#' + id + '[open]').waitFor({ state: 'visible' });
        if (page.url() !== before || page.context().pages().length !== tabs)
          fail(route + ': contact button navigated or opened a tab: ' + id);
        if (await page.locator('[data-contact-modal][open]').count() !== 1)
          fail(route + ': multiple contact dialogs opened');
        await page.keyboard.press('Escape');
        await page.locator('#' + id).waitFor({ state: 'hidden' });
        if (page.url() !== before || Math.abs(await page.evaluate(() => scrollY) - position) > 2)
          fail(route + ': closing contact changed URL or scroll position: ' + id);
      }
    }
  }
}

async function checkMobileContactRow(page) {
  for (const width of [320, 360, 390, 430, 768, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto(`${previewBase}/`, { waitUntil: 'load' });
    const layout = await page.locator('.editorial-identity .sidebar-contact nav .contact-button').evaluateAll((links) => {
      const boxes = links.map((link) => link.getBoundingClientRect());
      const visibleLabels = links.filter((link) => {
        const label = link.querySelector('span');
        return label && getComputedStyle(label).display !== 'none' && label.getBoundingClientRect().width > 0;
      }).length;
      return {
        count: links.length,
        rowCount: new Set(boxes.map((box) => Math.round(box.top))).size,
        widths: boxes.map((box) => box.width),
        minHeight: Math.min(...boxes.map((box) => box.height)),
        overflow: boxes.some((box) => box.left < -1 || box.right > innerWidth + 1),
        visibleLabels,
        order: links.map((link) => link.getAttribute('aria-label')).join(','),
        missingNames: links.filter((link) => !link.getAttribute('aria-label')?.trim()).length,
      };
    });
    if (layout.count !== 5) fail(`Mobile contact footer exposes ${layout.count} links at ${width}px; expected 5`);
    if (layout.rowCount !== 1) fail(`Mobile contact links use ${layout.rowCount} rows at ${width}px; expected 1`);
    if (Math.max(...layout.widths) - Math.min(...layout.widths) > 1) {
      fail(`Mobile contact links are not equally sized at ${width}px`);
    }
    if (layout.minHeight < 44) fail(`Mobile contact targets are shorter than 44px at ${width}px`);
    if (layout.overflow) fail(`Mobile contact row overflows at ${width}px`);
    if (layout.visibleLabels !== 5) fail(`Mobile contact row must show five labels at ${width}px`);
    if (layout.order !== '个人信息,企业微信,邮箱,GitHub,微信公众号') fail(`Incorrect mobile contact order at ${width}px`);
    if (layout.missingNames !== 0) fail(`Mobile contact row has ${layout.missingNames} unnamed links at ${width}px`);
  }
}

async function checkUnifiedMasthead(page) {
  const snapshot = async () => page.locator('.sa-nav').evaluate((header) => {
    const selectors = ['.sa-brand', '.primary-nav', '.fx-header-tools', '.brand-mark', '.brand-name', '.language-link', '[data-theme-toggle]', '[data-command-open]'];
    const rect = header.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      display: getComputedStyle(header).display,
      background: getComputedStyle(header).backgroundColor,
      blur: getComputedStyle(header).backdropFilter,
      controls: selectors.map((selector) => {
        const el = header.querySelector(selector);
        if (!el) return null;
        const box = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        return { selector, left: box.left - rect.left, top: box.top - rect.top, width: box.width, height: box.height, font: style.fontFamily, size: style.fontSize };
      }),
    };
  });
  for (const prefix of ['', '/en']) {
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(previewBase + prefix + '/', { waitUntil: 'load' });
      await page.locator('.sa-nav [data-command-open]').waitFor({ state: 'visible' });
      await page.evaluate(() => document.fonts.ready);
      const home = await snapshot();
      for (const route of ['/profile', '/projects', '/resources/', '/resume-academic']) {
        await page.goto(previewBase + prefix + route, { waitUntil: 'load' });
        await page.locator('.sa-nav [data-command-open]').waitFor({ state: 'visible' });
        await page.evaluate(() => document.fonts.ready);
        const current = await snapshot();
        if (current.display !== home.display || current.background !== home.background || current.blur !== home.blur ||
            Math.abs(current.width - home.width) > 2 || Math.abs(current.height - home.height) > 2)
          fail(prefix + route + ': masthead frame differs from home at ' + width + 'px');
        for (let i = 0; i < home.controls.length; i++) {
          const a = home.controls[i], b = current.controls[i];
          if (!a || !b || a.font !== b.font || a.size !== b.size ||
              ['left', 'top', 'width', 'height'].some((key) => Math.abs(a[key] - b[key]) > 2))
            fail(prefix + route + ': masthead control differs from home at ' + width + 'px: ' + (a?.selector ?? i));
        }
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkInteractions(page) {
  await page.goto(`${previewBase}/`, { waitUntil: 'load' });
  await page.locator('.sa-nav .language-link[href="/en/"]').click();
  await page.waitForURL(`${previewBase}/en/`);

  await page.goto(`${previewBase}/profile`, { waitUntil: 'load' });
  await page.evaluate(() => localStorage.setItem('resume-layout', 'minimal'));
  await page.reload({ waitUntil: 'load' });
  if ((await page.locator('#layoutToggle').count()) !== 0) fail('Retired minimal-mode control is still present');
  if (await page.evaluate(() => document.documentElement.classList.contains('minimal-mode'))) {
    fail('Legacy layout preference still changes the profile');
  }
  await page.evaluate(() => localStorage.removeItem('resume-layout'));

  for (const prefix of ['', '/en']) {
    await page.goto(`${previewBase}${prefix}/projects#ai-km`, { waitUntil: 'load' });
    if (!(await page.locator('#ai-km').evaluate((item) => item.open))) fail(`${prefix}: practice deep link did not open`);
    await page.goto(`${previewBase}${prefix}/profile`, { waitUntil: 'load' });
    await page.locator(`#projects a[href="${prefix}/chemexam"]`).click();
    await page.waitForURL(`${previewBase}${prefix}/chemexam`);
    if ((await page.locator('#responsibilities li').count()) < 3) fail('ChemExam responsibilities are incomplete');
    if ((await page.locator('#implementation article').count()) < 4) fail('ChemExam implementation is incomplete');
    if (
      (await page.locator('a[href="https://github.com/XCmiaow/chemexam-releases/releases/tag/v1.1.0"]').count()) !== 1
    ) {
      fail('ChemExam public release link is missing');
    }
    for (const route of ['resume-onepage', 'resume-academic', 'resume-career']) {
      await page.goto(`${previewBase}${prefix}/${route}`, { waitUntil: 'load' });
      if (!(await page.locator('#projects').innerText()).includes('ChemExam'))
        fail(`${prefix}/${route} omits ChemExam`);
    }
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${previewBase}/en/profile`, { waitUntil: 'load' });
  const nav = page.locator('.sa-nav');
  if (!(await nav.locator('.primary-nav').isVisible())) fail('Shared mobile navigation is not visible');
  if ((await nav.locator('.primary-link').count()) !== 3) fail('Shared mobile navigation has the wrong number of links');
  if (await nav.locator('#menuToggle, #navLinks').count()) fail('Legacy mobile menu remains');
  await nav.locator('[data-command-open]').click();
  await page.locator('#fluxian-command[open]').waitFor();
  await page.keyboard.press('Escape');

  await page.goto(`${previewBase}/materials`, { waitUntil: 'load' });
  await page.locator('a.cert-card').first().click();
  if ((await page.locator('#lightbox[open]').count()) !== 1) fail('Evidence lightbox did not open');
  await page.keyboard.press('Escape');
  if ((await page.locator('#lightbox[open]').count()) !== 0) fail('Escape did not close evidence lightbox');

  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => {} } });
  });
  await page.goto(`${previewBase}/#wechat`, { waitUntil: 'load' });
  await page.waitForSelector('#wechat[open]');
  const copy = page.locator('#wechat [data-copy-control]');
  if ((await copy.count()) !== 1) {
    fail('Home contact is missing the shared copy control');
  } else {
    const copiedLabel = await copy.getAttribute('data-copied-label');
    await copy.click();
    if ((await copy.innerText()).trim() !== copiedLabel) fail('Copy control did not expose its copied status');
  }

  await page.keyboard.press('Escape');
  await page.waitForSelector('#wechat', { state: 'hidden' });
  await page.goto(`${previewBase}/`, { waitUntil: 'load' });
  if ((await page.locator('.gravity-background .black-hole-scene').count()) !== 1)
    fail('Brand home lost its black-hole visual');
  if ((await page.locator('canvas[data-ember-canvas]').count()) !== 1) fail('Brand home lost its ember canvas');
  const homeChildren = page.locator('#main > :not(script)');
  if (
    (await homeChildren.count()) !== 1 ||
    !(await homeChildren.first().evaluate((element) => element.matches('.editorial-home')))
  ) {
    fail('Brand home must contain one editorial index');
  }
  if ((await page.locator('.editorial-content .project-entry').count()) !== 6) fail('Home project index is incomplete');
  if ((await page.locator('.editorial-identity .contact-button').count()) !== 5) {
    fail('Brand home must expose five sidebar contact buttons');
  }
  if (await page.locator('.sa-footer .footer-link').count()) fail('Homepage footer duplicates sidebar contacts');
  await page.setViewportSize({ width: 1440, height: 1000 });
}

async function checkEditorialHome(page) {
  for (const prefix of ['', '/en']) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${previewBase}${prefix}/`, { waitUntil: 'load' });
      const ids = await page.locator('.editorial-content > section').evaluateAll((sections) => sections.map((s) => s.id));
      if (ids.join(',') !== 'works,experience,learning') {
        fail(`${prefix}: editorial section order changed: ${ids.join(',')}`);
      }
      if (await page.locator('.editorial-identity .identity-name').count()) fail(`${prefix}: real name remains in brand sidebar`);
      if ((await page.locator('#experience .timeline-entry').count()) < 3) fail(`${prefix}: timeline incomplete`);
      const projects = page.locator('#works .project-entry');
      if ((await projects.count()) !== 6) fail(`${prefix}: six project entries required`);
      const selected = await page.locator('#works .featured').evaluateAll((items) => items.map((item) => item.getAttribute('data-project')));
      if (selected.join(',') !== 'bioisosteres,engiflow,chemexam') fail(`${prefix}: selected project order changed`);
      if ((await page.locator('#works .compact').count()) !== 3) fail(`${prefix}: compact archive incomplete`);
      for (const card of await projects.all()) {
        if ((await card.locator('.themed-project-diagram img:visible').count()) !== 1 || (await card.locator('.project-tags li').count()) < 2) {
          fail(`${prefix}: project illustration or method tags missing`);
        }
        if (await card.locator('.project-status').count()) fail(`${prefix}: unexpected project status`);
      }
      const gravityToggle = page.locator('[data-gravity-toggle]');
      const gravity = page.locator('.gravity-background');
      if ((await gravityToggle.count()) !== 1) fail(`${prefix}: missing gravity preference`);
      await page.locator('[data-display-open]').click();
      await gravityToggle.uncheck();
      if (await gravity.isVisible()) fail(`${prefix}: gravity switch did not hide background`);
      await page.locator('[data-display-motion]').selectOption('off');
      if ((await page.locator('html').getAttribute('data-motion')) !== 'off') fail(`${prefix}: motion preference missing`);
      await page.reload({ waitUntil: 'load' });
      if (await gravity.isVisible()) fail(`${prefix}: gravity preference was not persisted`);
      if ((await page.locator('html').getAttribute('data-motion')) !== 'off') fail(`${prefix}: motion preference was not persisted`);
      await page.locator('[data-display-open]').click();
      await page.locator('[data-display-reset]').click();
      await page.keyboard.press('Escape');
      if (!(await gravity.isVisible())) fail(`${prefix}: gravity switch did not restore background`);
      await page.locator('#works').scrollIntoViewIfNeeded();
      await page.waitForTimeout(250);
      if (width > 900) {
        const top = await page.locator('.editorial-identity').evaluate((el) => el.getBoundingClientRect().top);
        if (top < 0 || top > 100) fail(`${prefix}: desktop identity not sticky at ${top}px`);
      }
    }
  }
}

async function checkPortfolio(page) {
  for (const prefix of ['', '/en']) {
    for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${previewBase}${prefix}/projects`, { waitUntil: 'load' });
      const cards = page.locator('.work-card');
      if ((await cards.count()) !== 6) fail(`${prefix}/projects: expected six core projects`);
      const links = await cards.evaluateAll((items) => items.map((item) => item.getAttribute('href')));
      if (new Set(links).size !== 6) fail(`${prefix}/projects: duplicate project links`);
      const category = page.locator('[data-project-group]');
      const query = page.locator('[data-project-query]');
      await category.selectOption('research');
      if ((await cards.filter({ visible: true }).count()) !== 2) fail(`${prefix}: research filter failed`);
      await query.fill('Gaussian');
      if ((await cards.filter({ visible: true }).count()) !== 1) fail(`${prefix}: method filter failed`);
      await query.fill('');
      await category.selectOption('all');
      if ((await cards.filter({ visible: true }).count()) !== 6) fail(`${prefix}: reset filter failed`);
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)) {
        fail(`${prefix}/projects: horizontal overflow at ${width}px`);
      }
    }
    await page.goto(`${previewBase}${prefix}/profile`, { waitUntil: 'load' });
    if ((await page.locator('#projects .project-entry').count()) !== 6) {
      fail(`${prefix}/profile: selected works are incomplete`);
    }
    await page.locator('#projects .project-entry').first().click();
    await page.waitForURL(`${previewBase}${prefix}/research/bioisosteres`);
    await page.locator('.case-index').waitFor({ state: 'visible' });
    const expected = prefix
      ? ['Approach', 'Contribution', 'Results and progress', 'Validation', 'Problem and objectives', 'Scope and limitations']
      : ['技术路线', '个人贡献', '成果与进展', '验证', '问题与目标', '范围与局限'];
    const headings = await page.locator('.case-index section h2').allTextContents();
    if (JSON.stringify(headings.map(heading => heading.trim())) !== JSON.stringify(expected)) {
      fail(`${prefix}/research/bioisosteres: case structure is incomplete`);
    }
    if ((await page.locator('.featured-study .method-steps li').count()) !== 4 ||
        !(await page.locator('.featured-study .case-question').count())) {
      fail(`${prefix}/research/bioisosteres: research question or method steps missing`);
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkPersistentNavigation(page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(previewBase + '/', { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelector('[data-ember-canvas]')?.dataset.emberReady === 'true');
  await page.evaluate(() => scrollTo({ top: 700, behavior: 'instant' }));
  await page.waitForSelector('.fx-masthead[data-scroll-hidden]', { state: 'attached' });
  await page.evaluate(() => scrollTo({ top: 300, behavior: 'instant' }));
  await page.waitForSelector('.fx-masthead:not([data-scroll-hidden])', { state: 'attached' });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.evaluate(() => {
    window.__gravityNode = document.querySelector('.gravity-background');
    window.__gravityCanvas = document.querySelector('[data-ember-canvas]');
    window.__gravityFluid = document.querySelector('.magnetic-fluid canvas');
  });
  await page.locator('#works a.text-link[href="/projects"]').click();
  await page.waitForURL(/\/projects\/?$/);
  await page.locator('.sa-nav').waitFor({ state: 'visible' });
  await page.waitForFunction(() => document.querySelector('[data-command-open]')?.hidden === false);
  if (!await page.evaluate(() =>
    window.__gravityNode === document.querySelector('.gravity-background') &&
    window.__gravityCanvas === document.querySelector('[data-ember-canvas]') &&
    window.__gravityFluid === document.querySelector('.magnetic-fluid canvas')
  )) fail('Gravity render nodes were replaced by client navigation');
  await page.locator('[data-command-open]').click();
  await page.locator('#fluxian-command[open]').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('[data-display-open]').click();
  await page.locator('[data-display-dialog][open]').waitFor();
  await page.keyboard.press('Escape');
  await page.goBack();
  await page.locator('.editorial-home').waitFor({ state: 'visible' });
  if (!await page.evaluate(() => window.__gravityCanvas === document.querySelector('[data-ember-canvas]'))) {
    fail('Gravity canvas was replaced on history back');
  }
}

async function checkWebsiteQr(page) {
  const resource = await page.request.get(previewBase + '/assets/website-qr.svg');
  if (!resource.ok()) fail('Existing website QR resource is unavailable');
  for (const prefix of ['', '/en']) {
    for (const route of ['', 'profile', 'resume-onepage', 'resume-academic', 'resume-career']) {
      await page.goto(`${previewBase}${prefix}/${route}`, { waitUntil: 'load' });
      if (await page.locator('.site-qr, .website-share, img[src*="website-qr.svg"]').count()) {
        fail(`${prefix}/${route}: unnecessary main-site QR is displayed`);
      }
      if (await page.locator('#experience').count()) {
        const text = await page.locator('#experience').innerText();
        if (/学习委员|教学信息员|Class Academic Representative|Teaching Information Liaison/i.test(text)) {
          fail(`${prefix}/${route}: low-priority routine roles remain visible`);
        }
      }
    }
  }
}

async function checkResumeAlignment(page) {
  for (const prefix of ['', '/en']) {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`${previewBase}${prefix}/profile`, { waitUntil: 'load' });
    const layout = await page.locator('.profile-layout').evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    if (layout !== 2) fail(`${prefix}/profile: expected two-column editorial layout`);
    const columns = await page.locator('#honors .compact-award').evaluateAll((rows) =>
      rows.map((row) => {
        const children = [...row.children];
        return children.map((child) => Math.round(child.getBoundingClientRect().left));
      }),
    );
    if (columns.length === 0 || columns.some((row) => row.length !== 3)) {
      fail(`${prefix}/profile: award rows must contain date, level and title`);
    } else if (columns.some((row) => row.some((x, index) => Math.abs(x - columns[0][index]) > 1))) {
      fail(`${prefix}/profile: award columns are not aligned`);
    }

    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(`${previewBase}${prefix}/profile`, { waitUntil: 'load' });
      const overflow = await page.locator('.profile-hero, .profile-sections, .compact-award').evaluateAll(
        (nodes) => nodes.some((node) => node.scrollWidth > node.clientWidth + 2),
      );
      if (overflow) fail(`${prefix}/profile: resume content overflows at ${width}px`);
    }

    for (const route of ['resume-onepage', 'resume-academic', 'resume-career']) {
      await page.goto(`${previewBase}${prefix}/${route}`, { waitUntil: 'load' });
      if ((await page.locator('.metric-strip .metric').count()) !== 3) {
        fail(`${prefix}/${route}: expected GPA, class rank and major rank only`);
      }
    }
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkTopics(page) {
  for (const prefix of ['', '/en']) {
    await page.goto(previewBase + prefix + '/research/bioisosteres', { waitUntil: 'load' });
    const link = page.locator('.topic-links a[href="' + prefix + '/topics/computational-chemistry/"]');
    await link.click();
    await page.locator('.topic-page h1').waitFor({ state: 'visible' });
    if ((await page.locator('.topic-group a[href="' + prefix + '/research/cellulose-cof"]').count()) !== 1)
      fail('Computational chemistry topic missing related project');
    await checkLinks(page, prefix + '/topics/computational-chemistry/');
    const other = prefix ? '/topics/computational-chemistry/' : '/en/topics/computational-chemistry/';
    if (!(await page.locator('link[rel="alternate"][hreflang="' + (prefix ? 'zh' : 'en') + '"]').getAttribute('href'))?.endsWith(other))
      fail('Topic alternate language metadata missing');
    await page.setViewportSize({ width: 320, height: 720 });
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1))
      fail('Topic page overflows mobile viewport');
    await page.setViewportSize({ width: 1440, height: 900 });
  }
}

async function checkCommandPalette(page) {
  const response = await page.request.get(previewBase + '/search-index.json');
  if (!response.ok()) fail('Public search index is unavailable');
  else {
    const index = await response.json();
    for (const lang of ['zh', 'en']) {
      const entries = index.filter((entry) => entry.lang === lang);
      for (const project of ['EngiFlow', 'ChemExam']) {
        if (!entries.some((entry) => (entry.title + ' ' + entry.href).toLowerCase().includes(project.toLowerCase()))) fail(`${lang}: missing search entry for ${project}`);
      }
      for (const entry of entries) {
        const url = new URL(entry.href, previewBase);
        const target = await page.request.get(url.href);
        if (url.hash && !hasFragmentTarget(url)) fail('Search index contains a broken anchor: ' + entry.href);
        if (!target.ok()) fail(`Search index contains a broken link: ${entry.href}`);
      }
    }
  }
  for (const route of ['/', '/en/profile']) {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(previewBase + route, { waitUntil: 'load' });
    await page.locator('[data-command-open]').click();
    const panel = page.locator('#fluxian-command');
    await panel.waitFor({ state: 'visible' });
    await panel.locator('input').fill('ＣｈｅｍＥｘａｍ');
    const result = panel.locator('.command-item').filter({ hasText: 'ChemExam' }).first();
    await result.waitFor();
    if (!(await result.getAttribute('href'))?.endsWith('/chemexam')) fail(route + ': incorrect search result');
    if (!(await result.locator('.command-description').count())) fail(route + ': result description missing');
    await page.keyboard.press('Escape');
    await panel.waitFor({ state: 'hidden' });
    if (!(await page.locator('[data-command-open]').evaluate((el) => el === document.activeElement))) {
      fail(route + ': command palette does not restore focus');
    }
    await page.keyboard.press('Control+k');
    await panel.waitFor({ state: 'visible' });
    await panel.locator('input').fill(route === '/' ? '切换明暗主题' : 'Toggle color theme');
    const previous = await page.locator('html').getAttribute('data-theme');
    await page.keyboard.press('Enter');
    await panel.waitFor({ state: 'hidden' });
    if ((await page.locator('html').getAttribute('data-theme')) === previous) fail(route + ': theme command failed');
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkReadingAndCases(page) {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of ['/research/bioisosteres', '/engiflow', '/chemexam', '/en/research/bioisosteres', '/en/engiflow', '/en/chemexam']) {
    await page.goto(previewBase + route, { waitUntil: 'load' });
    const links = await page.locator('.case-nav a, .case-toc a').evaluateAll(nodes => nodes.map(node => node.hash.slice(1)));
    if (links.length < 5 || !await page.evaluate(ids => ids.every(id => document.getElementById(id)), links)) {
      fail(route + ': case navigation missing section targets');
    }
    if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)) fail(route + ': case page overflow');
  }
  const article = '/silicon-ashes/courses/ai-research-efficiency/01-ai-history/';
  const key = 'fluxian-reading:' + article.replace(/\/$/, '');
  await page.goto(previewBase + '/', { waitUntil: 'load' });
  await page.evaluate(k => localStorage.setItem(k, '0.45'), key);
  await page.goto(previewBase + article, { waitUntil: 'load' });
  const tools = page.locator('[data-reading-tools]');
  if (await tools.isVisible()) {
    const resume = tools.locator('[data-reading-resume]');
    await resume.waitFor({ state: 'visible' });
    await resume.click();
    await page.waitForFunction(() => {
      const bar = document.querySelector('[data-reading-tools] progress');
      return bar && bar.value >= 35 && bar.value <= 55;
    });
    const outline = tools.locator('[data-reading-outline]');
    if (await outline.isVisible()) {
      await outline.locator('summary').click();
      const links = await outline.locator('a').evaluateAll(nodes => nodes.map(node => decodeURIComponent(node.hash.slice(1))));
      if (links.length < 2 || !await page.evaluate(ids => ids.every(id => document.getElementById(id)), links)) fail('Reading contents contains invalid anchors');
    }
  }
  await page.evaluate(k => localStorage.removeItem(k), key);
  await page.setViewportSize({ width: 1440, height: 900 });
}

async function checkPrint(page) {
  for (const route of printRoutes) {
    await page.goto(`${previewBase}${route}`, { waitUntil: 'load' });
    const pages = pdfPageCount(await page.pdf({ format: 'A4', printBackground: true }));
    if (pages !== 1) fail(`${route}: prints to ${pages} pages instead of one`);
  }

  const handout = '/silicon-ashes/courses/ai-research-efficiency/handout/';
  await page.emulateMedia({ media: 'print' });
  await page.goto(`${previewBase}${handout}`, { waitUntil: 'load' });
  const printStyle = await page.evaluate(() => {
    const nav = document.querySelector('.sa-nav');
    const prose = document.querySelector('.course-prose');
    return {
      navDisplay: nav ? getComputedStyle(nav).display : 'missing',
      bodyBackground: getComputedStyle(document.body).backgroundColor,
      proseColor: prose ? getComputedStyle(prose).color : 'missing',
    };
  });
  if (printStyle.navDisplay !== 'none') fail(`${handout}: brand navigation remains visible when printing`);
  if (printStyle.bodyBackground !== 'rgb(255, 255, 255)') fail(`${handout}: print background is not white`);
  if (printStyle.proseColor !== 'rgb(17, 17, 17)') fail(`${handout}: print prose is not dark and readable`);
  const handoutPages = pdfPageCount(await page.pdf({ format: 'A4', printBackground: true }));
  if (handoutPages < 6 || handoutPages > 100) fail(`${handout}: unexpected PDF length (${handoutPages} pages)`);
  await page.emulateMedia({ media: 'screen' });
}

await withPreview(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, serviceWorkers: 'block' });
  page.setDefaultTimeout(8000);
  page.setDefaultNavigationTimeout(12000);
  page.on('console', (message) => {
    if (message.type() === 'error') fail(`Console error on ${page.url()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => fail(`Page error on ${page.url()}: ${error.message}`));
  try {
    for (const route of staticRouteLocales()) await checkRoute(page, route);
    await checkXml(page);
    await checkCourse(page);
    await checkStudyLibrary(page);
    await checkLearningSpace(page);
    await checkStudyManager(browser);
    await checkInPlaceContacts(page);
    await checkMobileContactRow(page);
    await checkUnifiedMasthead(page);
    await checkInteractions(page);
    await checkEditorialHome(page);
    await checkPortfolio(page);
    await checkPersistentNavigation(page);
    await checkWebsiteQr(page);
    await checkResumeAlignment(page);
    await checkTopics(page);
    await checkCommandPalette(page);
    await checkReadingAndCases(page);
    await checkPrint(page);
  } finally {
    await browser.close();
  }
});

if (failures.length) {
  console.error(JSON.stringify({ failures, routeResults }, null, 2));
  process.exit(1);
}

console.log(JSON.stringify({ browserRoutes: 'ok', routes: routeResults.length, interactions: 'ok', print: 'ok' }));
