// Gates that read files only: counts and stamps, typed digits, banned phrases, inline code and
// browser storage, internal links, page weight, copy unit tests.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { BANNED, BANNED_POLICY, BUDGET, PENDING, RENDERED } from './config.mjs';
import { base } from '../scripts/serve.mjs';

export const ROOT = path.resolve(import.meta.dirname, '..');
export const DIST = path.join(ROOT, 'dist');
const GEN = path.join(ROOT, 'src', 'data', 'generated');

export function walk(dir, ext) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(p, ext));
    else if (!ext || ext.some((e) => d.name.endsWith(e))) out.push(p);
  }
  return out;
}

const read = (f) => fs.readFileSync(f, 'utf8');
const gz = (buf) => zlib.gzipSync(buf, { level: 9 }).length;
const rel = (f) => path.relative(ROOT, f).replaceAll('\\', '/');
/** dist file -> its site path ("/registry/openai/x/") */
export const sitePath = (f) => '/' + path.relative(DIST, f).replaceAll('\\', '/').replace(/index\.html$/, '');
const text = (html) =>
  html
    .replace(/<script\b[\s\S]*?<\/script>/g, ' ')
    .replace(/<style\b[\s\S]*?<\/style>/g, ' ')
    .replace(/<svg\b[\s\S]*?<\/svg>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ');

/** Q16: no digit typed in a template. Tags (attributes) are markup; everything else is text. */
export function digits() {
  const errors = [];
  for (const f of walk(path.join(ROOT, 'src'), ['.astro'])) {
    let s = read(f).replace(/^---[\s\S]*?\n---/, '');
    s = s.replace(/<(script|style)\b[\s\S]*?<\/\1>/g, '').replace(/<!--[\s\S]*?-->/g, '');
    s = s.replace(/<\/?(?:[A-Za-z][\w:.-]*)?(?:\s(?:[^<>{}]|\{[^{}]*(?:\{[^{}]*\}[^{}]*)*\})*)?\/?>/g, ' ');
    // identifiers (C18_TAGLINE, fmtStamp) are code; a digit left after removing them was typed
    s = s.replace(/[A-Za-z_$][\w$]*/g, '');
    s.split('\n').forEach((line) => {
      if (/\d/.test(line)) errors.push(`${rel(f)}: typed digit in "${line.trim().slice(0, 80)}"`);
    });
  }
  return errors;
}

/** Q21: banned phrases in anything the site serves as text. */
export function banned() {
  const errors = [];
  for (const f of walk(DIST, ['.html', '.md', '.txt', '.xml', '.json'])) {
    const t = f.endsWith('.html') ? text(read(f)) : read(f);
    // the release's own documents, rendered verbatim, are held to the policy lines only
    const rendered = RENDERED.some((re) => re.test(sitePath(f))) || /feeds\/(changelog|reports)\.xml$/.test(f.replaceAll('\\', '/'));
    for (const re of rendered ? BANNED_POLICY : BANNED) {
      const m = t.match(re);
      if (m) errors.push(`${rel(f)}: "${t.slice(Math.max(0, m.index - 40), m.index + 40).trim()}"`);
    }
  }
  return errors;
}

/** H5 and C34: no inline script or style, no browser storage, no cookies. */
export function inline() {
  const errors = [];
  for (const f of walk(DIST, ['.html'])) {
    const h = read(f);
    for (const m of h.matchAll(/<script\b([^>]*)>/g)) {
      if (!/\bsrc=/.test(m[1]) && !/type="application\/ld\+json"/.test(m[1])) errors.push(`${rel(f)}: inline <script>`);
    }
    if (/<style\b/.test(h)) errors.push(`${rel(f)}: inline <style>`);
    if (/\sstyle="/.test(h.replace(/<svg\b[\s\S]*?<\/svg>/g, ''))) errors.push(`${rel(f)}: style attribute`);
    if (/\son[a-z]+="/.test(h)) errors.push(`${rel(f)}: inline event handler`);
  }
  for (const f of walk(DIST, ['.js', '.mjs'])) {
    const s = read(f);
    for (const api of ['document.cookie', 'localStorage', 'sessionStorage', 'indexedDB']) {
      if (s.includes(api)) errors.push(`${rel(f)}: uses ${api}`);
    }
  }
  return errors;
}

function targetFile(p) {
  let f = path.join(DIST, p);
  if (p.endsWith('/')) f = path.join(f, 'index.html');
  return fs.existsSync(f) && fs.statSync(f).isFile() ? f : null;
}

/** Internal links and assets resolve; fragments exist on their page. */
export function links() {
  const errors = [];
  const b = base();
  const idsCache = new Map();
  const ids = (f) => {
    if (!idsCache.has(f)) idsCache.set(f, new Set([...read(f).matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
    return idsCache.get(f);
  };
  const pending = new Set(PENDING);
  for (const f of walk(DIST, ['.html'])) {
    const h = read(f).replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, '');
    for (const m of h.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|data:)/.test(u)) continue;
      if (u.startsWith('#')) {
        if (u.length > 1 && !ids(f).has(u.slice(1))) errors.push(`${rel(f)}: missing anchor ${u}`);
        continue;
      }
      if (!u.startsWith(b)) { errors.push(`${rel(f)}: link outside the base path: ${u}`); continue; }
      const [p, frag] = ('/' + u.slice(b.length)).split('#');
      const t = targetFile(p.split('?')[0]);
      if (!t) { if (!pending.has(p)) errors.push(`${rel(f)}: broken link ${u}`); continue; }
      if (frag && t.endsWith('.html') && !ids(t).has(frag)) errors.push(`${rel(f)}: missing anchor ${u}`);
    }
  }
  return errors;
}

/** Slice 1: one page per entry and alias; Q17 source, read date and note; Q19/C20 the stamp. */
export function counts() {
  const errors = [];
  const reg = JSON.parse(read(path.join(GEN, 'registry.json')));
  const build = JSON.parse(read(path.join(GEN, 'build.json')));
  const byId = new Map(reg.entries.map((e) => [e.id, e]));
  const models = walk(path.join(DIST, 'registry'), ['index.html']).filter((f) => sitePath(f).split('/').length === 5);
  if (models.length !== reg.counts.pages) errors.push(`model pages ${models.length}, registry pages ${reg.counts.pages}`);
  if (reg.counts.pages !== reg.counts.entries + reg.counts.aliases) errors.push('pages != entries + aliases');
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  for (const p of reg.pages) {
    const f = path.join(DIST, 'registry', p.vendor, p.slug, 'index.html');
    if (!fs.existsSync(f)) { errors.push(`missing page for ${p.slug}`); continue; }
    const h = read(f);
    const e = byId.get(p.entry);
    if (!h.includes(`href="${esc(e.sourceUrl)}"`)) errors.push(`${p.slug}: no source link`);
    if (!h.includes(`<time datetime="${e.fetchedAt}">`)) errors.push(`${p.slug}: no read date`);
    if (!h.includes(esc(e.notes))) errors.push(`${p.slug}: no vendor note`);
    if (!h.includes(`<h1>${esc(p.slug)}</h1>`)) errors.push(`${p.slug}: h1 is not the id`);
  }
  // Q20: machine files. /registry.json is the shipped file, byte for byte.
  for (const p of ['registry.json', 'feeds/retirements.xml', 'sitemap.xml', 'robots.txt', 'favicon.ico', 'site.webmanifest',
    'brand/wordmark.svg', 'brand/icon.svg', 'brand/apple-touch-icon.png', 'brand/icon-192.png', 'brand/icon-512.png',
    'llms.txt', 'feeds/changelog.xml', 'feeds/reports.xml', 'docs.md', 'changelog.md']) {
    if (!fs.existsSync(path.join(DIST, p))) errors.push(`missing /${p}`);
  }
  if (fs.existsSync(path.join(DIST, 'registry.json'))
    && read(path.join(DIST, 'registry.json')) !== read(path.join(GEN, 'registry-shipped.json'))) {
    errors.push('/registry.json differs from the registry the release ships');
  }
  const sitemap = fs.existsSync(path.join(DIST, 'sitemap.xml')) ? read(path.join(DIST, 'sitemap.xml')) : '';
  const b = base();
  for (const f of walk(DIST, ['.html'])) {
    const h = read(f);
    const sp = sitePath(f);
    if (!sp.endsWith('.html') && !sitemap.includes(`${b.slice(0, -1)}${sp}</loc>`)) errors.push(`${sp}: not in sitemap.xml`);
    // S5: every page has a social image, and it was rendered
    const og = h.match(/<meta property="og:image" content="([^"]+)"/);
    if (!og) errors.push(`${sp}: no og:image`);
    else {
      const p = new URL(og[1].replace(/&amp;/g, '&')).pathname;
      if (!targetFile('/' + p.slice(b.length))) errors.push(`${sp}: social image ${p} was not rendered`);
    }
    const m = h.match(/<p id="built" data-version="([^"]+)"/);
    if (!m) errors.push(`${rel(f)}: no built-from stamp`);
    else if (m[1] !== build.version || !/^v\d+\.\d+\.\d+$/.test(build.tag)) errors.push(`${rel(f)}: stamp ${m[1]} is not the release ${build.tag}`);
  }
  return errors;
}

/** JS chunks a script pulls in, statically or by dynamic import. */
function jsClosure(file, seen = new Set()) {
  if (seen.has(file) || !fs.existsSync(file)) return seen;
  seen.add(file);
  const s = read(file);
  for (const m of s.matchAll(/(?:import\(|from\s*|import\s*)["'`](\.{1,2}\/[^"'`]+\.js)["'`]/g)) jsClosure(path.resolve(path.dirname(file), m[1]), seen);
  return seen;
}

/** Q3: page weight and script budgets, compressed. */
export function weight() {
  const errors = [];
  const b = base();
  const report = [];
  const toFile = (u) => targetFile('/' + u.slice(b.length).split('#')[0].split('?')[0]);
  for (const f of walk(DIST, ['.html'])) {
    const h = read(f);
    const sp = sitePath(f);
    const js = new Set();
    // the visit counter (ADR-0057, under 1 KB) is the one script allowed on otherwise script-free pages
    for (const m of h.matchAll(/<script\b[^>]*\ssrc="([^"]+)"/g)) { if (m[1].endsWith('/count.js')) continue; const t = toFile(m[1]); if (t) jsClosure(t, js); }
    for (const m of h.matchAll(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g)) { const t = toFile(m[1]); if (t) jsClosure(t, js); }
    const css = [...h.matchAll(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map((m) => toFile(m[1])).filter(Boolean);
    const fonts = new Set();
    for (const c of css) for (const m of read(c).matchAll(/url\(([^)]+\.woff2)\)/g)) fonts.add(toFile(m[1].replace(/["']/g, '')));
    const imgs = [...h.matchAll(/<img\b[^>]*\ssrc="([^"]+)"/g)].map((m) => toFile(m[1])).filter(Boolean);
    const jsBytes = [...js].reduce((a, x) => a + gz(fs.readFileSync(x)), 0);
    const total = gz(Buffer.from(h)) + jsBytes + css.reduce((a, x) => a + gz(fs.readFileSync(x)), 0)
      + [...fonts].reduce((a, x) => a + fs.statSync(x).size, 0) + imgs.reduce((a, x) => a + fs.statSync(x).size, 0);
    report.push({ page: sp, js: jsBytes, total });
    if (fonts.size > BUDGET.fonts) errors.push(`${sp}: ${fonts.size} font files`);
    if (BUDGET.noScript.some((re) => re.test(sp)) && jsBytes > 0) errors.push(`${sp}: ships ${jsBytes} B of script, budget 0`);
    const isHome = sp === '/';
    if (jsBytes > (isHome ? BUDGET.homeScripts : BUDGET.otherScripts)) errors.push(`${sp}: scripts ${jsBytes} B over budget`);
    if (isHome && total > BUDGET.homePage) errors.push(`${sp}: page ${total} B over budget`);
  }
  return { errors, report };
}

/** Home: claims that depend on the demo capture and the registry (C5, C10, C15, Q15, Q18). */
export async function home() {
  const errors = [];
  const f = path.join(DIST, 'index.html');
  if (!fs.existsSync(f)) return ['no homepage'];
  const h = read(f);
  const t = text(h);
  const demo = JSON.parse(read(path.join(GEN, 'demo.json')));
  const build = JSON.parse(read(path.join(GEN, 'build.json')));
  const copy = await import('../src/lib/copy.ts');
  if (demo.exitCode !== 1) errors.push(`C10 says the demo exits 1; the capture exited ${demo.exitCode}`);
  if (demo.version !== build.version) errors.push(`C15: the capture ran modelpin ${demo.version}, the release is ${build.version}`);
  if (demo.commands.length !== 5) errors.push(`Q15: ${demo.commands.length} demo commands, the copy says five`);
  const cmd = (h.match(/<pre class="cmd">([\s\S]*?)<\/pre>/) || [])[1] || '';
  for (const c of demo.commands) if (!text(cmd).includes(c)) errors.push(`Q15: the try card lacks "${c}"`);
  if (!t.includes(copy.C3_SENTENCE)) errors.push('Q18: the sentence is not on the page word for word');
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  if (text(`<p>${desc}</p>`).trim() !== copy.C3_SENTENCE) errors.push('Q18: the meta description is not the sentence');
  if (!t.includes('Example, not a real run')) errors.push('G-hero-7: the balance has no "Example, not a real run" label');
  const out = demo.output.split('\n').find((l) => l.startsWith('REGRESSION'));
  if (!out || !t.includes(out)) errors.push('C15: the terminal does not show the captured output');
  return errors;
}

/** C22 and ADR-0056/0054: the paid check's fixed line matches the registry; security says nothing pending. */
export async function pages() {
  const errors = [];
  const copy = await import('../src/lib/copy.ts');
  const reg = JSON.parse(read(path.join(GEN, 'registry.json')));
  const build = JSON.parse(read(path.join(GEN, 'build.json')));
  const f = path.join(DIST, 'paid-check', 'index.html');
  const live = build.buildDate <= copy.C22_FACTS.date;
  if (live !== fs.existsSync(f)) errors.push(`paid check: built=${fs.existsSync(f)} on ${build.buildDate}, offer date ${copy.C22_FACTS.date}`);
  if (live) {
    const wave = reg.entries.filter((e) => e.vendor === 'openai' && e.retiredAt === copy.C22_FACTS.date && !e.modality).map((e) => e.id).sort();
    if (JSON.stringify(wave) !== JSON.stringify([...copy.C22_FACTS.ids].sort())) errors.push(`C22: the registry's OpenAI shutdowns on ${copy.C22_FACTS.date} are ${wave.join(', ')}`);
    for (const id of copy.C22_FACTS.ids) {
      const e = reg.entries.find((x) => x.id === id);
      if (!e || e.replacementId !== copy.C22_FACTS.replacement) errors.push(`C22: ${id} no longer names ${copy.C22_FACTS.replacement}`);
    }
    if (/\d+\s*(USD|EUR|\$|€|£)|\$\s*\d/.test(text(read(f)))) errors.push('ADR-0056: the paid-check page shows a price');
  }
  const sec = path.join(DIST, 'security', 'index.html');
  if (fs.existsSync(sec) && /advisor(y|ies) (is|are) (pending|coming)|0\.5\.8|audit|GHSA-|unfixed|pending fix/i.test(text(read(sec)))) errors.push('ADR-0054: the security page mentions a pending fix or audit');
  const txt = path.join(DIST, '.well-known', 'security.txt');
  if (!fs.existsSync(txt)) errors.push('missing /.well-known/security.txt');
  else {
    const exp = (read(txt).match(/^Expires: (.+)$/m) || [])[1];
    const days = (Date.parse(exp) - Date.parse(build.buildDate)) / 86400000;
    if (!(days > 0 && days <= 180)) errors.push(`security.txt Expires ${exp} is not within 180 days of the build`);
  }
  return errors;
}

/** C13 wording cases and other copy rules, run against the real copy module. */
export async function unit() {
  const errors = [];
  const copy = await import('../src/lib/copy.ts');
  const eq = (a, b, what) => { if (a !== b) errors.push(`${what}: got "${a}", want "${b}"`); };
  eq(copy.c13When(44, '2027-01-14'), 'Shuts down in 44 days', 'C13 N>1');
  eq(copy.c13When(2, '2026-12-03'), 'Shuts down in 2 days', 'C13 N=2');
  eq(copy.c13When(1, '2026-12-02'), 'Shuts down tomorrow', 'C13 N=1');
  eq(copy.c13When(0, '2026-12-01'), 'Shuts down today', 'C13 N=0');
  eq(copy.c13When(-3, '2026-11-28'), 'Shut down 28 Nov 2026', 'C13 past');
  eq(copy.modelAnswer('x', null, null), 'x has no announced shutdown date.', 'S6 none');
  eq(copy.modelAnswer('x', '2026-11-28', -3), 'x shut down on 28 Nov 2026.', 'S6 past');
  eq(copy.modelAnswer('x', '2027-01-14', 44), 'x shuts down on 14 Jan 2027.', 'S6 future');
  eq(copy.modelTitle('x', null), 'x retirement date: none announced | Modelpin', 'S1 title');
  return errors;
}
