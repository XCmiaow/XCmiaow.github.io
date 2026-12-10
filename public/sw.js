const CACHE = 'resume-v33';
const RUNTIME = 'fluxian-runtime-v33';
const SAVED = 'fluxian-saved-study-v1';
const ROUTE_CONTRACT = '/route-contract.json';
const OFFLINE = '/offline.html';
const CACHEABLE_PREFIXES = ['/assets/', '/styles/', '/_astro/', '/silicon-ashes/courses/ai-research-efficiency/'];
const BYPASS_PREFIXES = ['/admin/', '/write/'];
const MAX_ENTRY_BYTES = 5 * 1024 * 1024;
const MAX_RUNTIME_ENTRIES = 20; // 20 entries × 5 MiB = at most 100 MiB of response bodies.
let appShellPromise;
let writes = Promise.resolve();

async function parseRouteContract(response) {
  if (!response.ok) throw new Error('Route contract unavailable');
  const payload = await response.json();
  if (payload?.version !== 1 || !Array.isArray(payload.appShell) ||
      payload.appShell.some((route) => typeof route !== 'string' || !route.startsWith('/') || route.startsWith('//'))) {
    throw new Error('Route contract payload is invalid');
  }
  return payload.appShell;
}

function getAppShell() {
  if (!appShellPromise) {
    appShellPromise = caches.open(CACHE)
      .then((cache) => cache.match(ROUTE_CONTRACT))
      .then((response) => response || fetch(ROUTE_CONTRACT, { cache: 'no-store' }))
      .then(parseRouteContract)
      .catch((error) => { appShellPromise = undefined; throw error; });
  }
  return appShellPromise;
}

function isBypassed(url) {
  return BYPASS_PREFIXES.some((prefix) => url.pathname === prefix.slice(0, -1) || url.pathname.startsWith(prefix));
}

function isStudyFile(url) {
  return url.origin === location.origin && !url.search && !url.hash &&
    url.pathname.startsWith('/study-materials/') &&
    /\.(pdf|docx|pptx|xlsx|txt|md|zip|png|jpe?g)$/i.test(url.pathname);
}

async function isCacheable(request, url) {
  if (request.method !== 'GET') return false;
  if (url.origin !== location.origin) return false;
  if (url.search) return false;
  if (isBypassed(url) || isStudyFile(url) || request.headers.has('Range')) return false;
  if (/\.(pdf|zip|docx|pptx|xlsx|mp4|webm|glb|gltf)$/i.test(url.pathname)) return false;
  return (await getAppShell()).includes(url.pathname) ||
    CACHEABLE_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    request.mode === 'navigate';
}

self.addEventListener('install', (event) => {
  event.waitUntil(fetch(ROUTE_CONTRACT, { cache: 'no-store' })
    .then(parseRouteContract)
    .then(async (appShell) => {
      appShellPromise = Promise.resolve(appShell);
      const cache = await caches.open(CACHE);
      await cache.addAll([...new Set([...appShell, OFFLINE, '/styles/brand-fonts.css'])].map((path) => new Request(path, { cache: 'reload' })));
    }));
  // Do not skipWaiting automatically: open readers keep their current worker.
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) =>
      (/^resume-v\d+$/.test(key) && key !== CACHE) ||
      (/^fluxian-runtime-v\d+$/.test(key) && key !== RUNTIME)
    ).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function storeRuntime(request, response) {
  if (response.status !== 200 || response.type !== 'basic' || response.redirected ||
      /no-store|private/i.test(response.headers.get('Cache-Control') || '')) return;
  const length = Number(response.headers.get('Content-Length') || 0);
  if (length > MAX_ENTRY_BYTES) return;
  // Bound the decoded response, not just the compressed Content-Length.
  const reader = response.body?.getReader();
  if (!reader) return;
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_ENTRY_BYTES) {
        void reader.cancel();
        return;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const headers = new Headers(response.headers);
  headers.delete('Content-Encoding');
  headers.set('Content-Length', String(size));
  const stored = new Response(new Blob(chunks), { status: 200, headers });
  const operation = writes.catch(() => {}).then(async () => {
    const cache = await caches.open(RUNTIME);
    await cache.delete(request);
    const keys = await cache.keys();
    for (const key of keys.slice(0, Math.max(0, keys.length - MAX_RUNTIME_ENTRIES + 1))) await cache.delete(key);
    await cache.put(request, stored);
  });
  writes = operation.catch(() => {});
  await operation;
}

async function savedResponse(request, url) {
  const cache = await caches.open(SAVED);
  const response = await cache.match(url.href);
  if (!response) return fetch(request);
  const range = request.headers.get('Range');
  if (!range) return response;
  // PDF viewers may request single byte ranges.
  const blob = await response.blob();
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  if (!match || (!match[1] && !match[2])) return new Response(null, {
    status: 416, headers: { 'Content-Range': 'bytes */' + blob.size },
  });
  const start = match[1] ? Number(match[1]) : Math.max(0, blob.size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(blob.size - 1, Number(match[2])) : blob.size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= blob.size) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + blob.size } });
  }
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/octet-stream',
      'Content-Range': 'bytes ' + start + '-' + end + '/' + blob.size,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

async function handleFetch(event, url) {
  const request = event.request;
  if (isStudyFile(url)) return savedResponse(request, url);
  let cacheable = false;
  try { cacheable = await isCacheable(request, url); } catch {}
  const navigation = request.mode === 'navigate' || request.headers.get('accept')?.includes('text/html');
  const core = await caches.open(CACHE);
  const runtime = await caches.open(RUNTIME);
  const cached = cacheable ? (await core.match(request)) || (await runtime.match(request)) : undefined;
  // Hashed Astro assets are immutable; stable public asset URLs must be revalidated online.
  if (!navigation && cached && url.pathname.startsWith('/_astro/')) return cached;
  try {
    const response = await fetch(request);
    if (cacheable && response.ok) {
      const copy = response.clone();
      event.waitUntil(storeRuntime(request, copy).catch(() => {}));
    }
    return response;
  } catch {
    if (cached) return cached;
    if (navigation) {
      // Only public cached documents may be used when query filters are present.
      if (url.search && /^\/(en\/)?resources\/?$/.test(url.pathname)) {
        const base = await core.match(url.pathname);
        if (base) return base;
      }
      const offline = await core.match(OFFLINE);
      if (offline) return offline;
    }
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin || isBypassed(url)) return;
  event.respondWith(handleFetch(event, url));
});

// Explicit saves are separate from transient caching and survive site updates.
self.addEventListener('message', (event) => {
  const port = event.ports[0];
  if (!port) return;
  if (event.data?.type === 'FLUXIAN_ACTIVATE_UPDATE') {
    event.waitUntil((async () => {
      try {
        // Never replace another open reader or editor's active worker.
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        if (windows.some((client) => client.id !== event.source?.id)) {
          port.postMessage({ ok: false, reason: 'other-windows' });
          return;
        }
        // Only activate an installed worker whose core shell is already complete.
        if (!(await (await caches.open(CACHE)).match(OFFLINE))) throw new Error('Incomplete release');
        port.postMessage({ ok: true });
        await self.skipWaiting();
      } catch {
        port.postMessage({ ok: false, reason: 'unavailable' });
      } finally {
        port.close();
      }
    })());
    return;
  }
  if (event.data?.type === 'FLUXIAN_OFFLINE_STATUS') {
    port.postMessage({ ok: true });
    port.close();
    return;
  }
  if (!['FLUXIAN_SAVE_STUDY', 'FLUXIAN_REMOVE_STUDY'].includes(event.data?.type)) return;
  event.waitUntil((async () => {
    try {
      const url = new URL(event.data.href, location.origin);
      if (!isStudyFile(url)) throw new Error('Invalid study file');
      const cache = await caches.open(SAVED);
      if (event.data.type === 'FLUXIAN_REMOVE_STUDY') {
        await cache.delete(url.href);
      } else {
        const response = await fetch(url.href, { cache: 'no-store' });
        if (response.status !== 200 || response.redirected || response.type !== 'basic' ||
            /text\/html/i.test(response.headers.get('Content-Type') || '')) throw new Error('File unavailable');
        await cache.put(url.href, response);
      }
      port.postMessage({ ok: true });
    } catch {
      port.postMessage({ ok: false });
    } finally {
      port.close();
    }
  })());
});
