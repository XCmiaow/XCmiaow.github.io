import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { chromium } from 'playwright';

const root = process.cwd();
const host = '127.0.0.1';
const port = Number(process.env.PWA_QA_PORT || 4340);
const base = `http://${host}:${port}`;
const failures = [];
const checks = [];
const routes = readJson('src/data/routes.json');
const expectedAppShell = [
  ...routes
    .filter((route) => route.kind === 'static' && route.pwa === true)
    .flatMap((route) => [route.zh.path, route.en.path]),
  '/styles/site.css',
  '/manifest.json',
  '/route-contract.json',
  // Static offline fallback is not a site route, but must be precached.
  '/offline.html',
]
  .filter((route, index, all) => all.indexOf(route) === index)
  .sort();

function fail(message) {
  failures.push(message);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
}

function readText(file) {
  return fs.readFileSync(path.join(root, file), 'utf8');
}

function runStaticChecks() {
  const manifest = readJson('public/manifest.json');
  const requiredManifestFields = ['name', 'short_name', 'description', 'start_url', 'scope', 'display', 'theme_color'];
  for (const field of requiredManifestFields) {
    if (!manifest[field]) fail(`manifest.json is missing ${field}`);
  }
  if (manifest.start_url !== '/') fail(`manifest start_url must be "/": ${manifest.start_url}`);
  if (manifest.scope !== '/') fail(`manifest scope must be "/": ${manifest.scope}`);
  if (manifest.name !== 'FLUXIAN-LAB' || manifest.short_name !== 'FLUXIAN-LAB') {
    fail(`manifest name must reflect the primary brand: ${manifest.name}`);
  }
  if (!['standalone', 'fullscreen', 'minimal-ui'].includes(manifest.display)) {
    fail(`manifest display should be installable, got ${manifest.display}`);
  }
  if (!/^#[0-9a-f]{6}$/i.test(manifest.theme_color || '')) {
    fail(`manifest theme_color must be a 6-digit hex color: ${manifest.theme_color}`);
  }
  if (!Array.isArray(manifest.icons) || manifest.icons.length < 2) {
    fail('manifest must define at least two icons');
  }
  for (const icon of manifest.icons || []) {
    if (!icon.src?.startsWith('/')) fail(`manifest icon src must be root-relative: ${icon.src}`);
    if (!icon.sizes || !icon.type) fail(`manifest icon is missing sizes/type: ${JSON.stringify(icon)}`);
    const iconPath = path.join(root, 'public', icon.src || '');
    if (!fs.existsSync(iconPath)) fail(`manifest icon file does not exist: ${icon.src}`);
    if (!icon.src.startsWith('/assets/brand/') || icon.type !== 'image/png') {
      fail(`manifest icon must use the new PNG brand assets: ${icon.src}`);
    }
    if (fs.existsSync(iconPath)) {
      const bytes = fs.readFileSync(iconPath);
      if (bytes.length < 24 || bytes.toString('hex', 0, 8) !== '89504e470d0a1a0a') {
        fail(`invalid PNG: ${icon.src}`);
      } else if (
        icon.sizes !== `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`
      ) {
        fail(`manifest icon size mismatch: ${icon.src}`);
      }
    }
  }

  for (const [size, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
    if (!manifest.icons.some((icon) => icon.sizes === size && icon.purpose === purpose)) {
      fail(`manifest is missing ${size} ${purpose} icon`);
    }
  }
  const sw = readText('public/sw.js');
  const version = Date.parse(readJson('dist/build-meta.json').buildTime);
  const builtWorker = readText('dist/sw.js');
  if (!builtWorker.includes(`const CACHE = 'resume-v${version}';`) || !builtWorker.includes(`const RUNTIME = 'fluxian-runtime-v${version}';`)) fail('Built worker cache names do not match release metadata');
  if (!/const\s+CACHE\s*=\s*['"]resume-v\d+['"]/.test(sw)) fail('service worker cache name must be versioned');
  if (!/self\.addEventListener\(['"]install['"]/.test(sw)) fail('service worker must handle install');
  if (!/self\.addEventListener\(['"]activate['"]/.test(sw)) fail('service worker must handle activate');
  if (!/self\.addEventListener\(['"]fetch['"]/.test(sw)) fail('service worker must handle fetch');
  if (/const\s+APP_SHELL\s*=\s*\[/.test(sw)) fail('service worker must not hard-code an APP_SHELL route array');

  const builtContractPath = path.join(root, 'dist', 'route-contract.json');
  if (!fs.existsSync(builtContractPath)) {
    fail('build output is missing /route-contract.json');
  } else {
    const contract = JSON.parse(fs.readFileSync(builtContractPath, 'utf8'));
    if (contract.version !== 1) fail(`route contract version must be 1: ${contract.version}`);
    if (!Array.isArray(contract.appShell)) {
      fail('route contract appShell must be an array');
    } else if (JSON.stringify(contract.appShell) !== JSON.stringify(expectedAppShell)) {
      fail(`route contract appShell does not match routes.json: ${JSON.stringify(contract.appShell)}`);
    }
  }

  checks.push({ staticManifest: true, staticServiceWorker: true });
}

function startPreview() {
  return spawn(`npm run preview -- --host ${host} --port ${port}`, [], {
    cwd: root,
    stdio: 'ignore',
    shell: true,
    windowsHide: true,
  });
}

function stopPreview(child) {
  if (child.exitCode !== null) return;
  if (process.platform === 'win32') {
    spawn('taskkill', ['/pid', String(child.pid), '/t', '/f'], { stdio: 'ignore', windowsHide: true });
  } else {
    child.kill('SIGTERM');
  }
}

async function waitForPreview(child) {
  let lastError = '';
  for (let i = 0; i < 60; i += 1) {
    if (child.exitCode !== null) throw new Error(`Preview exited early with code ${child.exitCode}`);
    try {
      const res = await fetch(base);
      if (res.ok) return;
      lastError = `HTTP ${res.status}`;
    } catch (error) {
      lastError = error.message;
    }
    await wait(250);
  }
  throw new Error(`Preview server did not become ready: ${lastError}`);
}

async function runBrowserChecks() {
  const fixtureUrl = '/study-materials/__pwa_qa_fixture.txt';
  const fixturePath = path.join(root, 'dist', fixtureUrl.slice(1));
  fs.mkdirSync(path.dirname(fixturePath), { recursive: true });
  if (fs.existsSync(fixturePath)) throw new Error('PWA fixture path already exists');
  fs.writeFileSync(fixturePath, 'fluxian-offline-fixture');
  const workerPath = path.join(root, 'dist/sw.js');
  const originalWorker = fs.readFileSync(workerPath, 'utf8');
  const child = startPreview();
  try {
    await waitForPreview(child);
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({ baseURL: base, serviceWorkers: 'allow' });
    const page = await context.newPage();
    let offlineProbe = false;
    page.setDefaultTimeout(10000);
    page.on('console', (msg) => {
      const text = msg.text();
      if (offlineProbe && /net::ERR_(INTERNET_DISCONNECTED|CONNECTION_CLOSED)/.test(text)) return;
      if (msg.type() === 'error') fail(`console error: ${text}`);
    });
    page.on('pageerror', (error) => fail(`page error: ${error.message}`));

    await page.goto('/', { waitUntil: 'load' });
    const manifestResponse = await page.request.get(`${base}/manifest.json`);
    if (!manifestResponse.ok()) fail(`manifest request failed with ${manifestResponse.status()}`);
    const swResponse = await page.request.get(`${base}/sw.js`);
    if (!swResponse.ok()) fail(`service worker request failed with ${swResponse.status()}`);
    const contractResponse = await page.request.get(`${base}/route-contract.json`);
    if (!contractResponse.ok()) fail(`route contract request failed with ${contractResponse.status()}`);
    const onlineContract = contractResponse.ok() ? await contractResponse.json() : null;
    if (JSON.stringify(onlineContract?.appShell) !== JSON.stringify(expectedAppShell)) {
      fail(`online route contract appShell does not match routes.json: ${JSON.stringify(onlineContract?.appShell)}`);
    }

    const registration = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false };
      let readyTimeout = 0;
      try {
        const reg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((_, reject) => {
            readyTimeout = window.setTimeout(
              () => reject(new Error('service worker did not become ready within 10000ms')),
              10000,
            );
          }),
        ]);
        await new Promise((resolve) => setTimeout(resolve, 100));
        return {
          supported: true,
          scope: reg.scope,
          scriptURL: reg.active?.scriptURL || reg.waiting?.scriptURL || reg.installing?.scriptURL || '',
          controller: !!navigator.serviceWorker.controller,
        };
      } finally {
        window.clearTimeout(readyTimeout);
      }
    });
    if (!registration.supported) fail('service worker is not supported in browser context');
    if (!registration.scope?.endsWith('/')) fail(`service worker scope is unexpected: ${registration.scope}`);
    if (!registration.scriptURL?.endsWith('/sw.js'))
      fail(`service worker script URL is unexpected: ${registration.scriptURL}`);

    await page.waitForFunction(async () => (await caches.keys()).some((key) => /^resume-v\d+$/.test(key)));
    const cacheState = await page.evaluate(async (shellRoutes) => {
      const cacheNames = await caches.keys();
      const routeState = {};
      for (const route of shellRoutes) {
        routeState[route] = !!(await caches.match(route));
      }
      return { cacheNames, routeState };
    }, expectedAppShell);
    for (const [route, cached] of Object.entries(cacheState.routeState)) {
      if (!cached) fail(`service worker cache is missing ${route}`);
    }

    await page.waitForFunction(() => !!navigator.serviceWorker.controller);
    await page.goto('/resources/', { waitUntil: 'load' });
    await page.locator('[data-offline-study]').waitFor({ state: 'visible' });
    const saved = await page.evaluate(async (href) => {
      const response = await fetch(href);
      const text = await response.text();
      const autoCached = !!(await caches.match(href));
      const request = (type, value) => new Promise((resolve) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => resolve(false), 5000);
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          channel.port1.close();
          resolve(event.data?.ok === true);
        };
        navigator.serviceWorker.controller.postMessage({ type, href: value }, [channel.port2]);
      });
      const invalid = await request('FLUXIAN_SAVE_STUDY', '/admin/resources/');
      const ok = await request('FLUXIAN_SAVE_STUDY', href);
      const savedCache = await caches.open('fluxian-saved-study-v1');
      return { text, autoCached, invalid, ok, cached: !!(await savedCache.match(href)) };
    }, fixtureUrl);
    if (saved.text !== 'fluxian-offline-fixture' || saved.autoCached || saved.invalid || !saved.ok || !saved.cached)
      fail('Explicit study save or automatic-cache exclusion failed: ' + JSON.stringify(saved));

    await page.goto('/resources/#offline-study', { waitUntil: 'load' });
    await page.reload({ waitUntil: 'load' });
    await page.locator('[data-offline-study][open]').waitFor({ state: 'visible' });
    const fixtureLink = page.locator('[data-offline-list] a').filter({ hasText: '__pwa_qa_fixture.txt' });
    await fixtureLink.waitFor({ state: 'visible' });
    await page.locator('[data-offline-query]').fill('___no_match___');
    if (await fixtureLink.isVisible()) fail('Offline search failed to hide nonmatching files');
    await page.locator('[data-offline-query]').fill('');
    if (!(await fixtureLink.isVisible())) fail('Offline search failed to restore files');
    if (!(await page.locator('[data-offline-usage]').textContent())?.includes('容量'))
      fail('Offline file size summary missing');

    // Publish a synthetic newer worker to this local preview only, preserving real dist files.
    const other = await context.newPage();
    await other.goto('/profile', { waitUntil: 'load' });
    await other.waitForFunction(() => !!navigator.serviceWorker.controller);
    const version = Date.parse(readJson('dist/build-meta.json').buildTime);
    const nextVersion = version + 1;
    const newWorker = originalWorker.replace(
      "const CACHE = 'resume-v" + version + "';",
      "const CACHE = 'resume-v" + nextVersion + "';",
    ).replace(
      "const RUNTIME = 'fluxian-runtime-v" + version + "';",
      "const RUNTIME = 'fluxian-runtime-v" + nextVersion + "';",
    );
    try {
      fs.writeFileSync(workerPath, newWorker);
      await page.evaluate(() => window.dispatchEvent(new Event('focus')));
      await page.locator('[data-pwa-update]').waitFor({ state: 'visible', timeout: 25000 });
      const applyUpdate = page.locator('[data-update-apply]');
      await applyUpdate.waitFor({ state: 'visible', timeout: 25000 });
      const before = await page.evaluate(() => navigator.serviceWorker.controller?.state);
      if (before !== 'activated') fail('Old worker stopped before user approved update');
      await applyUpdate.click();
      await page.waitForFunction(() => document.querySelector('[data-update-status]')?.textContent.includes('其他窗口'));
      if (!(await applyUpdate.isVisible())) fail('Blocked update should remain available');
      if (other.isClosed() || !other.url().endsWith('/profile')) fail('Update interrupted the other reader');
      const stillWaiting = await page.evaluate(async () => Boolean((await navigator.serviceWorker.ready).waiting));
      if (!stillWaiting) fail('New worker activated before other reader closed');
      await other.close();
      await page.evaluate(() => localStorage.setItem('fluxian-library-favorites-v1', JSON.stringify([
        { href: '/research/bioisosteres', title: 'QA update fixture', time: 1 },
      ])));
      const reloaded = page.waitForEvent('load', { timeout: 20000 });
      await applyUpdate.click();
      await reloaded;
      await page.waitForFunction(async ({ oldName, newName }) => {
        const names = await caches.keys();
        return names.includes(newName) && !names.includes(oldName);
      }, { oldName: 'resume-v' + version, newName: 'resume-v' + nextVersion });
      await page.waitForLoadState('load');
      const retained = await page.evaluate(async (href) => {
        const cache = await caches.open('fluxian-saved-study-v1');
        return !!(await cache.match(href)) && localStorage.getItem('fluxian-library-favorites-v1')?.includes('QA update fixture');
      }, fixtureUrl);
      if (!retained) fail('Release activation removed saved study data or local favorites');
      await page.goto('/resources/#offline-study', { waitUntil: 'load' });
    } finally {
      if (!other.isClosed()) await other.close();
    }

    offlineProbe = true;
    await context.setOffline(true);
    const bytes = await page.evaluate(async (href) => {
      const full = await fetch(href);
      const range = await fetch(href, { headers: { Range: 'bytes=0-6' } });
      return { full: await full.text(), range: await range.text(), status: range.status };
    }, fixtureUrl);
    if (bytes.full !== 'fluxian-offline-fixture' || bytes.range !== 'fluxian' || bytes.status !== 206)
      fail('Offline saved file or range request failed: ' + JSON.stringify(bytes));
    await page.goto('/__pwa_qa_missing_offline_page', { waitUntil: 'domcontentloaded' });
    if (!(await page.locator('h2').first().textContent())?.includes('Offline')) fail('Missing branded offline fallback');

    await page.goto('/profile', { waitUntil: 'domcontentloaded' });
    const offlineH1 = await page
      .locator('h1')
      .first()
      .textContent()
      .catch(() => '');
    if (offlineH1?.trim() !== '方绪杰') fail(`offline /profile rendered unexpected h1: ${offlineH1}`);
    const removed = await page.evaluate(async (href) => {
      const channel = new MessageChannel();
      const ok = await new Promise((resolve) => {
        const timer = setTimeout(() => resolve(false), 5000);
        channel.port1.onmessage = (event) => {
          clearTimeout(timer);
          channel.port1.close();
          resolve(event.data?.ok === true);
        };
        navigator.serviceWorker.controller.postMessage({ type: 'FLUXIAN_REMOVE_STUDY', href }, [channel.port2]);
      });
      const cache = await caches.open('fluxian-saved-study-v1');
      return ok && !(await cache.match(href));
    }, fixtureUrl);
    if (!removed) fail('Removing an offline copy failed');
    await context.setOffline(false);
    await wait(100);
    offlineProbe = false;

    checks.push({ registration, cacheState, offlineRoute: '/profile', offlineH1: offlineH1?.trim() });
    await browser.close();
  } finally {
    fs.writeFileSync(workerPath, originalWorker);
    stopPreview(child);
    fs.rmSync(fixturePath, { force: true });
  }
}

runStaticChecks();
await runBrowserChecks();

const result = { failures, checks };
if (failures.length) {
  console.error(JSON.stringify(result, null, 2));
  process.exit(1);
}

console.log(JSON.stringify(result, null, 2));
