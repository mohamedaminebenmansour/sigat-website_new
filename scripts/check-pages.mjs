/**
 * Opens EVERY page before a deployment and fails if one does not work.
 *   node scripts/check-pages.mjs            checks dist/ (run "ng build" first)
 *   node scripts/check-pages.mjs --live     checks https://www.sigatbusiness.com (first visit, French)
 * For each page (list = public/sitemap.xml): opened directly in 4 languages on desktop and in French on a phone,
 * then reached by clicking the menu. Fails on: script error, missing file, no heading, too little text,
 * wrong page, sideways scroll. Also checks that a server failure is recovered.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { join, extname } from 'node:path';
import { createRequire } from 'node:module';
// PLAYWRIGHT_DIR: folder holding playwright-core when it is not installed in the project
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url)('playwright-core');

const LIVE = process.argv.includes('--live');
const SITE = 'https://www.sigatbusiness.com';
const paths = [...readFileSync('public/sitemap.xml', 'utf8').matchAll(/<loc>(.*?)<\/loc>/g)].map(m => new URL(m[1]).pathname);
let base = SITE, server;
if (!LIVE) {
  const root = join(process.cwd(), 'dist', 'sigat-website', 'browser');
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
  server = createServer((q, r) => {
    let f = join(root, decodeURIComponent(new URL(q.url, 'http://x').pathname));
    if (!existsSync(f) || statSync(f).isDirectory()) {
      if (extname(f)) { r.writeHead(404).end(); return; }
      f = join(root, 'index.html');
    }
    r.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
    createReadStream(f).pipe(r);
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
}
const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox'] });
const own = u => u.startsWith(base);
const failures = [];
let done = 0;

async function open({ path, lang, phone }) {
  const name = `${path}${lang === 'fr' ? '' : ' [' + lang + ']'}${phone ? ' [phone]' : ''}`;
  const ctx = await browser.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 }, isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
  await ctx.route(/\.mp4(\?|$)|tile\.openstreetmap|basemaps|arcgisonline/, r => r.abort());
  const page = await ctx.newPage(), bad = [];
  page.on('pageerror', e => bad.push('script error: ' + e.message.slice(0, 160)));
  page.on('response', r => { if (own(r.url()) && r.status() >= 400) bad.push(`${r.status()} ${new URL(r.url()).pathname}`); });
  try {
    await page.goto(`${base}${path}${lang === 'fr' ? '' : '?lang=' + lang}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => document.querySelector('main h1')?.innerText.trim() && document.querySelector('main').innerText.length > 300, null, { timeout: 15000 });
    await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 900) { scrollTo(0, y); await new Promise(r => setTimeout(r, 40)); } });
    await page.waitForTimeout(300);
    const s = await page.evaluate(() => ({ at: location.pathname, wide: document.documentElement.scrollWidth - innerWidth,
      broken: [...document.images].filter(i => i.complete && !i.naturalWidth && i.currentSrc.startsWith(location.origin)).map(i => i.currentSrc.split('/').pop()) }));
    if (s.at !== (path === '/' ? '/home' : path)) bad.push('ended on ' + s.at);
    if (s.wide > 1) bad.push(`scrolls sideways by ${s.wide}px`);
    if (s.broken.length) bad.push('broken pictures: ' + s.broken.slice(0, 4));
  } catch (e) { bad.push('did not open: ' + e.message.split('\n')[0]); }
  if (bad.length) failures.push(`${name}: ${[...new Set(bad)].join('; ')}`);
  done++;
  await ctx.close();
}

const jobs = paths.flatMap(path => LIVE ? [{ path, lang: 'fr', phone: false }]
  : [...['fr', 'en', 'ar', 'zh'].map(lang => ({ path, lang, phone: false })), { path, lang: 'fr', phone: true }]);
await Promise.all(Array.from({ length: LIVE ? 2 : 6 }, async () => { for (let j; (j = jobs.shift());) await open(j); }));

// the menu, clicked page after page in one visit
{
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(base + '/home', { waitUntil: 'domcontentloaded' });
  for (const to of ['/projects', '/careers', '/expertise', '/hse', '/partnerships', '/contact', '/home']) {
    try {
      await page.waitForTimeout(1500);
      const more = page.locator(`header a[href="${to}"]`).first();
      if (!(await more.isVisible())) await page.locator('header nav button').first().click({ timeout: 5000 });
      await more.click({ timeout: 5000 });
      await page.waitForFunction(p => location.pathname === p && document.querySelector('main h1')?.innerText.trim(), to, { timeout: 10000 });
      done++;
    } catch (e) { failures.push(`menu click ${to}: ${e.message.split('\n')[0]}`); }
  }
  await page.context().close();
}

// the server fails while the visitor clicks: message, then the page opens once the server is back
if (!LIVE) {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  // data-saver visitor: nothing is loaded in advance, so the click really meets the failure
  await page.addInitScript(() => Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }));
  let down = false;
  await page.route('**/*', r => down && own(r.request().url()) ? r.fulfill({ status: 502, body: 'bad gateway' }) : r.fallback());
  await page.goto(base + '/home', { waitUntil: 'load' });
  await page.waitForTimeout(800);
  down = true;
  try {
    await page.click('header a[href="/projects"]');
    await page.waitForSelector('#net-note', { timeout: 6000 });
    down = false;
    await page.waitForFunction(() => location.pathname === '/projects' && document.querySelector('main h1')?.innerText.trim(), null, { timeout: 15000 });
    done++;
  } catch (e) { failures.push('recovery after a server failure: ' + e.message.split('\n')[0]); }
  // server lost AFTER the background loading: the other pages must still open
  const p2 = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  let down2 = false;
  await p2.route('**/*.js', r => down2 ? r.fulfill({ status: 502, body: 'x' }) : r.fallback());
  await p2.goto(base + '/home', { waitUntil: 'load' }); await p2.waitForTimeout(5000);
  down2 = true;
  try {
    await p2.click('header a[href="/projects"]');
    await p2.waitForFunction(() => location.pathname === '/projects' && document.querySelector('main h1')?.innerText.trim(), null, { timeout: 8000 });
    done++;
  } catch (e) { failures.push('pages loaded in advance: ' + e.message.split('\n')[0]); }
}
await browser.close(); server?.close();
console.log(`[check-pages] ${done} checks${LIVE ? ' on the live site' : ''}, ${failures.length} problem(s)`);
failures.forEach(f => console.log('  FAIL ' + f));
process.exit(failures.length ? 1 : 0);
