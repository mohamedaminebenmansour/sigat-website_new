/**
 * Prerender every public page, in every language, into static HTML (run after `ng build`).
 *
 * Why: the site is a single-page app, so the raw HTML of every address used to be the same
 * empty shell. Search engines and link previews (WhatsApp, LinkedIn, Facebook) then saw no
 * text and the same title everywhere. This script opens each page in headless Chrome, lets
 * Angular draw it, and saves:
 *   - the page's own <title>, description, canonical, hreflang and Open Graph tags;
 *   - a clean text copy of the page (headings, text, links, images with alt) inside <app-root>.
 * With JavaScript, Angular replaces that copy on start and `.js .pr-snap { display: none }`
 * (index.html) keeps it from flashing, so visitors see exactly the same site as before.
 *
 * Files, in dist/.../prerendered/: /about -> about.html, /about?lang=en -> about.en.html,
 * /projects/3 -> projects/3.html, the home page -> home.html (+ home.en.html ...).
 * public/.htaccess serves them at the normal addresses.
 * Pages come from public/sitemap.xml (the one list to edit), which is rewritten in dist with
 * the language alternates.
 *
 * Chrome: CHROME_PATH, else Google Chrome (preinstalled on GitHub's ubuntu runners), else Playwright's.
 */
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname, extname } from 'node:path';
import { chromium } from 'playwright-core';

const ORIGIN = 'https://www.sigatbusiness.com';
const LANGS = [
  { code: 'fr', hreflang: 'fr' },
  { code: 'en', hreflang: 'en' },
  { code: 'ar', hreflang: 'ar' },
  { code: 'zh', hreflang: 'zh-Hans' },
];
const root = join(process.cwd(), 'dist', 'sigat-website', 'browser');
const templatePath = join(root, 'index.html');
if (!existsSync(templatePath)) { console.error('[prerender] run "ng build" first'); process.exit(1); }
const template = readFileSync(templatePath, 'utf8');

const sitemapSrc = readFileSync(join(process.cwd(), 'public', 'sitemap.xml'), 'utf8');
const entries = [...sitemapSrc.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(m => ({
  path: new URL(m[1].match(/<loc>(.*?)<\/loc>/)[1]).pathname,
  rest: m[1].replace(/\s*<loc>.*?<\/loc>/, '').trim(),
}));

// ---- static server for dist (unknown paths -> index.html, like .htaccess) ----
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain' };
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let f = join(root, p);
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) f = templatePath;
  res.writeHead(200, { 'content-type': TYPES[extname(f)] ?? 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

const exe = process.env.CHROME_PATH || ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium',
  '/opt/pw-browsers/chromium-1243/chrome-linux/chrome'].find(existsSync);
const browser = await chromium.launch({ executablePath: exe, args: ['--no-sandbox', '--autoplay-policy=user-gesture-required'] });
console.log(`[prerender] ${entries.length} pages x ${LANGS.length} languages with ${exe ?? 'bundled Chromium'}`);

const url = (path, lang) => ORIGIN + (path === '/home' ? '/' : path) + (lang === 'fr' ? '' : `?lang=${lang}`);
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const problems = [];

async function render(path, lang) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  // no media downloads: the copy only needs the markup
  await ctx.route(/\.(mp4|webm)(\?|$)/, r => r.abort());
  await ctx.route(/fonts\.(googleapis|gstatic)\.com|cdnjs\.cloudflare\.com|tile\.openstreetmap|basemaps|arcgisonline/, r => r.abort());
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const route = path === '/' ? '/home' : path;
  await page.goto(`${base}${route}${lang === 'fr' ? '' : `?lang=${lang}`}`, { waitUntil: 'load' });
  const want = url(route, lang);
  await page.waitForFunction(w => document.querySelector('link[rel=canonical]')?.href === w
    && document.querySelector('main')?.innerText.trim().length > 200, want, { timeout: 30000 });
  // walk down the page so content revealed on scroll is in the DOM, then settle
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 700) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); }
    window.scrollTo(0, 0);
  });
  await page.waitForTimeout(1200);

  const out = await page.evaluate(() => {
    const meta = sel => document.querySelector(sel)?.getAttribute('content') ?? '';
    const noAlt = [...document.querySelectorAll('app-root img')].filter(i => !i.hasAttribute('alt')).map(i => i.getAttribute('src'));
    const clone = document.querySelector('app-root').cloneNode(true);
    clone.querySelectorAll('script,style,canvas,video,audio,iframe,svg,noscript,template,link,.leaflet-container,[aria-hidden="true"]:not(img)')
      .forEach(n => n.remove());
    const KEEP = new Set(['href', 'src', 'alt', 'width', 'height', 'lang', 'dir', 'datetime', 'title']);
    const walk = el => {
      for (const a of [...el.attributes]) if (!KEEP.has(a.name)) el.removeAttribute(a.name);
      if (el.tagName === 'IMG') {
        if (!el.getAttribute('src') || el.getAttribute('src').startsWith('data:')) { el.remove(); return; }
        el.setAttribute('loading', 'lazy'); el.setAttribute('decoding', 'async');
      }
      if (el.tagName === 'A' && el.getAttribute('href')?.startsWith('javascript')) el.removeAttribute('href');
      for (const c of [...el.children]) walk(c);
    };
    walk(clone);
    // drop comments and elements left with no text, image or link
    const tw = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
    const comments = []; while (tw.nextNode()) comments.push(tw.currentNode); comments.forEach(c => c.remove());
    for (const el of [...clone.querySelectorAll('*')].reverse())
      if (!el.textContent.trim() && !el.querySelector('img') && el.tagName !== 'IMG') el.remove();
    // unwrap Angular's own tags (app-*) and bare divs/spans with a single child, to keep the copy light
    for (const el of [...clone.querySelectorAll('*')].reverse())
      if (el.tagName.includes('-') || ((el.tagName === 'DIV' || el.tagName === 'SPAN') && !el.attributes.length && el.childNodes.length === 1 && el.firstChild.nodeType === 1))
        el.replaceWith(...el.childNodes);
    return {
      title: document.title, description: meta('meta[name=description]'),
      ogTitle: meta('meta[property="og:title"]'), ogDescription: meta('meta[property="og:description"]'),
      ogLocale: meta('meta[property="og:locale"]'), lang: document.documentElement.lang, dir: document.documentElement.dir || 'ltr',
      body: clone.innerHTML.replace(/\n\s*\n+/g, '\n').replace(/[ \t]{2,}/g, ' '), noAlt,
    };
  });
  await ctx.close();
  if (errors.length) problems.push(`${route} [${lang}] page errors: ${errors.join(' | ')}`);
  if (out.noAlt.length) problems.push(`${route} [${lang}] images without alt: ${out.noAlt.join(', ')}`);
  return { ...out, canonical: want, route };
}

function fill(r, lang) {
  let h = template;
  const alts = LANGS.map(l => `<link rel="alternate" hreflang="${l.hreflang}" href="${url(r.route, l.code)}">`).join('\n  ')
    + `\n  <link rel="alternate" hreflang="x-default" href="${url(r.route, 'fr')}">`;
  h = h.replace(/<html[^>]*>/, `<html lang="${esc(r.lang)}" dir="${esc(r.dir)}">`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(r.title)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(r.description)}">`)
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(r.ogTitle)}">`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(r.ogDescription)}">`)
    .replace(/<meta property="og:locale"[^>]*>/, `<meta property="og:locale" content="${esc(r.ogLocale)}">`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${r.canonical}">`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${r.canonical}">`)
    .replace(/(\s*<link rel="alternate" hreflang[^>]*>)+/, `\n  ${alts}`)
    .replace(/<app-root><\/app-root>/, `<app-root><div class="pr-snap">${r.body}</div></app-root>`);
  if (h.includes('<app-root></app-root>') || !h.includes('pr-snap')) throw new Error('template markers not found');
  return h;
}

const jobs = entries.flatMap(e => LANGS.map(l => ({ path: e.path, lang: l.code })));
let done = 0;
async function worker() {
  for (let job; (job = jobs.shift());) {
    let r;
    for (let attempt = 1; ; attempt++) {
      try { r = await render(job.path, job.lang); break; }
      catch (e) { if (attempt === 3) throw new Error(`${job.path} [${job.lang}]: ${e.message}`); }
    }
    const name = r.route === '/home' ? 'home' : r.route.slice(1);
    const file = join(root, 'prerendered', `${name}${job.lang === 'fr' ? '' : '.' + job.lang}.html`);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, fill(r, job.lang));
    console.log(`[prerender] ${++done}/${entries.length * LANGS.length} ${r.route} [${job.lang}] ${r.title}`);
  }
}
try {
  await Promise.all([worker(), worker(), worker(), worker()]);
} finally {
  await browser.close();
  server.close();
}

// sitemap with every language version of every page
const sm = ['<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">'];
for (const e of entries) for (const l of LANGS) {
  sm.push(`  <url>\n    <loc>${esc(url(e.path === '/' ? '/home' : e.path, l.code))}</loc>`);
  for (const a of LANGS) sm.push(`    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${esc(url(e.path === '/' ? '/home' : e.path, a.code))}"/>`);
  sm.push(`    <xhtml:link rel="alternate" hreflang="x-default" href="${esc(url(e.path === '/' ? '/home' : e.path, 'fr'))}"/>`);
  sm.push(`    ${e.rest.replace(/>\s*</g, '>\n    <')}\n  </url>`);
}
sm.push('</urlset>', '');
writeFileSync(join(root, 'sitemap.xml'), sm.join('\n'));

if (problems.length) console.warn('[prerender] warnings:\n  ' + problems.join('\n  '));
console.log(`[prerender] wrote ${done} pages and sitemap.xml (${entries.length * LANGS.length} addresses)`);
