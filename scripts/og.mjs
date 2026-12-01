// Social images (spec section 4, decision S5): 1200 x 630, cream, the wordmark top left, the page
// title in Inter 700 at 64 px, one data line in Geist Mono. Rendered after `astro build` by
// headless Chrome from one template; each page names its own image, title and line in its <head>.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launch, newTab } from '../gates/probe.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');
const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? walk(p) : d.name.endsWith('.html') ? [p] : [];
  });
}

const jobs = [];
let wordmark = '';
for (const f of walk(DIST)) {
  const h = fs.readFileSync(f, 'utf8');
  const meta = h.match(/<meta name="modelpin:og" content="([^"]*)"/);
  const img = h.match(/<meta property="og:image" content="([^"]*)"/);
  if (!meta || !img) continue;
  if (!wordmark) wordmark = (h.match(/<a class="brand"[^>]*>(<svg[\s\S]*?<\/svg>)/) || [])[1] || '';
  const { pathname } = new URL(unescape(img[1]));
  const base = (process.env.SITE_BASE || '/').replace(/\/?$/, '/');
  const out = path.join(DIST, pathname.startsWith(base) ? pathname.slice(base.length) : pathname.slice(1));
  jobs.push({ out, ...JSON.parse(unescape(meta[1])) });
}
if (!jobs.length) { console.error('og: no pages declare a social image'); process.exit(1); }

const font = (f) => pathToFileURL(path.join(ROOT, 'src', 'fonts', f)).href;
const template = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:Inter;src:url('${font('inter.woff2')}') format('woff2');font-weight:100 900}
@font-face{font-family:'Geist Mono';src:url('${font('geist-mono.woff2')}') format('woff2');font-weight:100 900}
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;background:#fbf6f0;color:#1d1d1f;font-family:Inter;-webkit-font-smoothing:antialiased;overflow:hidden}
.c{position:absolute;inset:72px 80px 64px;display:flex;flex-direction:column}
.wm svg{height:46px;width:auto;display:block}
.t{margin-top:auto;font:700 64px/1.08 Inter;font-variation-settings:'opsz' 32;letter-spacing:-.032em;max-width:1000px;overflow-wrap:anywhere;
  display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.l{margin-top:28px;font:400 24px/1.4 'Geist Mono';color:#6e6e73;max-width:1040px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.bar{position:absolute;left:0;right:0;bottom:0;height:10px;background:linear-gradient(90deg,#ffeadc,#ffd9c2 55%,#ffcfb2)}
</style></head><body><div class="c"><div class="wm">${wordmark}</div><p class="t" id="t"></p><p class="l" id="l"></p></div><div class="bar"></div></body></html>`;
const tpl = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mp-og-')), 'og.html');
fs.writeFileSync(tpl, template);

const { cdp, close } = await launch(9334);
try {
  const tab = await newTab(cdp, { width: 1200, height: 630 });
  await tab.goto(pathToFileURL(tpl).href);
  for (const j of jobs) {
    await tab.evalJs(async ({ title, line }) => {
      document.getElementById('t').textContent = title;
      document.getElementById('l').textContent = line;
      await document.fonts.ready;
    }, { title: j.title, line: j.line });
    const r = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1200, height: 630, scale: 1 } });
    fs.mkdirSync(path.dirname(j.out), { recursive: true });
    fs.writeFileSync(j.out, Buffer.from(r.data, 'base64'));
  }
  await tab.close();
} finally { close(); }
console.log(`og: rendered ${jobs.length} social images`);
