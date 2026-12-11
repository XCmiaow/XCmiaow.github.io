import fs from 'node:fs';
const key = process.env.UMAMI_API_KEY;
if (!key) {
  console.log('Study statistics unavailable: UMAMI_API_KEY not configured.');
  process.exit(0);
}
const base = 'https://api.umami.is/v1/websites/a4ca01a5-020c-41c7-946c-7bd2a29fa5b3';
const endAt = Date.now(), startAt = endAt - 30 * 86400000;
async function get(path, params) {
  const query = new URLSearchParams({ startAt: String(startAt), endAt: String(endAt), timezone: 'UTC', ...params });
  const response = await fetch(base + path + '?' + query, { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw Error('Analytics API returned ' + response.status);
  return response.json();
}
try {
  const stats = await get('/stats', { eventType: '1' });
  const pageviews = typeof stats.pageviews === 'number' ? stats.pageviews : stats.pageviews?.value ?? stats.views;
  if (!Number.isSafeInteger(pageviews) || pageviews < 0) throw Error('Invalid site pageview response');
  fs.writeFileSync('dist/site-stats.json', JSON.stringify({
    updatedAt: new Date(endAt).toISOString(), windowDays: 30, pageviews,
  }) + '\n');
  console.log('Site statistics snapshot updated.');
} catch (error) {
  console.warn('Site statistics unavailable: ' + error.message);
}
try {
  const index = JSON.parse(fs.readFileSync('src/data/study-index.json', 'utf8'));
  const counts = Object.fromEntries(index.map(f => [f.id, { views: 0, downloads: 0 }]));
  let pageviews = 0, downloads = 0;
  for (const path of ['/resources/', '/resources', '/en/resources/', '/en/resources']) {
    const data = await get('/stats', { path, eventType: '1' });
    const value = typeof data.pageviews === 'number' ? data.pageviews : data.pageviews?.value ?? data.views;
    if (!Number.isFinite(value) || value < 0) throw Error('Invalid pageview response');
    pageviews += value;
  }
  const series = await get('/events/series', { unit: 'day', limit: '5000' });
  if (!Array.isArray(series)) throw Error('Invalid event series response');
  for (const event of series) {
    if (!Number.isFinite(event.y) || event.y < 0 || typeof event.x !== 'string') throw Error('Invalid event row');
    const match = /^study-(view|download):(study-[0-9a-f]{16})$/.exec(event.x);
    if (!match) continue;
    if (match[1] === 'download') downloads += event.y;
    if (counts[match[2]]) counts[match[2]][match[1] === 'download' ? 'downloads' : 'views'] += event.y;
  }
  fs.writeFileSync('dist/study-stats.json', JSON.stringify({ updatedAt: new Date(endAt).toISOString(), pageviews, downloads, files: counts }) + '\n');
  console.log('Study statistics snapshot updated.');
} catch (error) {
  console.warn('Study statistics unavailable: ' + error.message);
}
