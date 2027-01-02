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
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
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
    // any quoting style (the first version matched double quotes only): an attribute named on*
    for (const tag of h.matchAll(/<[a-zA-Z][^>]*>/g)) {
      if (/\son[a-z]+\s*=/i.test(tag[0])) { errors.push(`${rel(f)}: inline event handler`); break; }
    }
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

/** A model page's own words: its description and its text, without the registry's note. */
const ownText = (h) => {
  const desc = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '';
  return `${desc} ${text(h.slice(h.indexOf('<main'), h.indexOf('</main>')).replace(/<blockquote\b[\s\S]*?<\/blockquote>/g, ' '))}`;
};

/** Slice 1: one page per entry and alias; Q17 source, read date and note; Q19/C20 the stamp. */
export function counts() {
  const errors = [];
  const reg = JSON.parse(read(path.join(GEN, 'registry.json')));
  const build = JSON.parse(read(path.join(GEN, 'build.json')));
  const byId = new Map(reg.entries.map((e) => [e.id, e]));
  const models = walk(path.join(DIST, 'registry'), ['index.html']).filter((f) => sitePath(f).split('/').length === 5);
  if (models.length !== reg.counts.pages) errors.push(`model pages ${models.length}, registry pages ${reg.counts.pages}`);
  if (reg.counts.pages !== reg.counts.entries + reg.counts.aliases) errors.push('pages != entries + aliases');
  for (const p of reg.pages) {
    const f = path.join(DIST, 'registry', p.vendor, p.slug, 'index.html');
    if (!fs.existsSync(f)) { errors.push(`missing page for ${p.slug}`); continue; }
    const h = read(f);
    const e = byId.get(p.entry);
    if (!h.includes(`href="${esc(e.sourceUrl)}"`)) errors.push(`${p.slug}: no source link`);
    if (!h.includes(`<time datetime="${e.fetchedAt}">`)) errors.push(`${p.slug}: no read date`);
    if (!h.includes(esc(e.notes))) errors.push(`${p.slug}: no vendor note`);
    if (!h.includes(`<h1>${esc(p.slug)}</h1>`)) errors.push(`${p.slug}: h1 is not the id`);
    // MP-502: a vendor can re-route an id after its date, so the page gives the date, never "shut down".
    if (e.retiredAt && e.daysLeft < 0 && /\bshut down\b/i.test(ownText(h))) errors.push(`${p.slug}: says "shut down" for a date that has passed`);
  }
  // MP-505: Google dates its two services apart, so a Google date comes with the service it is from, also
  // after the day, and never as "shuts down". Worked out again here from the file the release ships.
  for (const m of JSON.parse(read(path.join(GEN, 'registry-shipped.json'))).models) {
    if (m.provider !== 'google' || !m.retired_at || m.retired_at < reg.daysFrom) continue;
    const api = m.source_url.startsWith('https://ai.google.dev/');
    const ahead = byId.get(m.id).daysLeft >= 0;
    const other = m.notes.includes("as the replacement rather than Vertex's"); // the replacement is the Gemini API's
    for (const id of [m.id, ...(m.aliases ?? [])]) {
      const f = path.join(DIST, 'registry', 'google', id, 'index.html');
      if (!fs.existsSync(f)) continue; // reported above
      const own = ownText(read(f));
      const want = `${api ? `The earliest shutdown date of ${id} on the Gemini API` : `The shutdown date of ${id} on Vertex AI`} ${ahead ? 'is' : 'was'} `;
      if (own.split(want).length !== 3) errors.push(`${id}: the description and the page do not both say "${want}..."`);
      if (/\bshuts? down\b/i.test(own)) errors.push(`${id}: says "shuts down" for a date one Google service set`);
      if (other && !own.includes(`Replacement on the Gemini API: ${m.replacement_id}. Vertex AI names `)) errors.push(`${id}: does not say which service names which replacement`);
      if (other && !own.includes('Date read from ')) errors.push(`${id}: reads as if the replacement came from the page of the date`);
    }
    for (const [p, tag] of [['index.html', 'a'], ['registry/index.html', 'tr'], ['registry/google/index.html', 'tr'], ['feeds/retirements.xml', 'entry']]) {
      const f = path.join(DIST, p);
      if (!fs.existsSync(f)) continue;
      const item = read(f).split(new RegExp(`(?=<${tag}[ >])`)).map((s) => s.split(`</${tag}>`)[0]).find((s) => s.includes(`/registry/google/${m.id}/`));
      if (!item) { if (p !== 'index.html') errors.push(`/${p}: no line for ${m.id}`); continue; } // the home page shows ten at most
      const line = text(item);
      if (/\bshuts? down\b/i.test(line)) errors.push(`/${p}: says ${m.id} "shuts down"`);
      if ((ahead || tag === 'entry') && !line.includes(api ? 'arliest shutdown' : 'Vertex AI')) errors.push(`/${p}: does not say whose date ${m.id} has: "${line.trim()}"`);
      if (other && !line.includes('Gemini API')) errors.push(`/${p}: does not say the replacement of ${m.id} is the Gemini API's`);
      if (other && tag !== 'tr' && !line.includes('Date read ')) errors.push(`/${p}: reads as if the replacement of ${m.id} came from the page of its date`);
    }
  }
  // the same rule on the tables and in the feed, where no registry note is printed
  for (const p of ['registry/index.html', ...reg.vendors.map((v) => `registry/${v.id}/index.html`), 'feeds/retirements.xml']) {
    const f = path.join(DIST, p);
    if (fs.existsSync(f) && /\bshut down\b/i.test(text(read(f)))) errors.push(`/${p}: says "shut down" for a date that has passed`);
  }
  // MP-506: a Report's page and the sitemap give the day it was published, which can be after it ran
  const map = fs.existsSync(path.join(DIST, 'sitemap.xml')) ? read(path.join(DIST, 'sitemap.xml')) : '';
  for (const r of JSON.parse(read(path.join(GEN, 'docs.json'))).reports) {
    const f = path.join(DIST, 'reports', r.slug, 'index.html');
    if (!fs.existsSync(f)) { errors.push(`missing page for the Report ${r.slug}`); continue; }
    if (r.published < r.runDate) errors.push(`${r.slug}: published ${r.published}, before it ran on ${r.runDate}`);
    if (!read(f).includes(`"datePublished":"${r.published}"`)) errors.push(`${r.slug}: datePublished is not ${r.published}`);
    if (!new RegExp(`${r.path}</loc>\\s*<lastmod>${r.published}<`).test(map)) errors.push(`${r.slug}: sitemap.xml does not say ${r.published}`);
  }
  // an entity that was escaped twice shows as "&#39;" on the page
  for (const f of walk(DIST, ['.html'])) {
    const toc = (read(f).match(/<nav class="toc"[\s\S]*?<\/nav>/) || [''])[0];
    if (/&amp;(#39|amp|quot|lt|gt);/.test(toc)) errors.push(`${sitePath(f)}: "On this page" shows an HTML entity`);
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

/**
 * MP-472: one page per shutdown date, counted again here from the file the release ships, and never a
 * word that an id is gone. Notes are the registry's own text, so they are left out of the wording check.
 */
export async function shutdowns() {
  const errors = [];
  const { countWord, fmtDateLong } = await import('../src/lib/fmt.ts');
  const { daysFrom, vendors } = JSON.parse(read(path.join(GEN, 'registry.json')));
  const { models } = JSON.parse(read(path.join(GEN, 'registry-shipped.json')));
  const want = new Map();
  for (const m of models) if (m.retired_at && m.retired_at >= daysFrom) want.set(m.retired_at, [...(want.get(m.retired_at) ?? []), m]);
  const dir = path.join(DIST, 'shutdowns');
  if (!fs.existsSync(path.join(dir, 'index.html'))) return ['no /shutdowns/ page'];
  const built = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const d of built) if (!want.has(d)) errors.push(`/shutdowns/${d}/: the registry has no shutdown on that date`);
  const index = read(path.join(dir, 'index.html'));
  const llms = read(path.join(DIST, 'llms.txt'));
  for (const [date, list] of want) {
    const at = `/shutdowns/${date}/`;
    if (!built.includes(date)) { errors.push(`${at}: no page for ${list.length} registry entries`); continue; }
    const h = read(path.join(dir, date, 'index.html'));
    const main = h.slice(h.indexOf('<main'), h.indexOf('</main>'));
    const h1 = text((main.match(/<h1\b[\s\S]*?<\/h1>/) || [''])[0]);
    if (!h1.includes(fmtDateLong(date))) errors.push(`${at}: h1 "${h1.trim()}" does not name the date`);
    // who set the date: a Google date belongs to the page it was read from, Vertex AI's or the Gemini API's
    const setBy = new Map();
    for (const m of list) {
      const name = m.provider !== 'google' ? vendors.find((v) => v.id === m.provider).name
        : m.source_url.startsWith('https://ai.google.dev/') ? 'Gemini API' : 'Vertex AI';
      const ids = [m.id, ...(m.aliases ?? [])];
      setBy.set(name, [...(setBy.get(name) ?? []), ...ids]);
      for (const id of ids) if (!main.includes(`/registry/${m.provider}/${id}/"`)) errors.push(`${at}: no link to ${id}`);
    }
    for (const [name, ids] of setBy) {
      const held = `${countWord(ids.length).toLowerCase()} ${name} model id${ids.length > 1 ? 's' : ''}`;
      if (!h1.includes(held)) errors.push(`${at}: h1 does not say "${held}"`);
    }
    if (setBy.has('Gemini API') !== h1.includes('earliest shutdown date')) errors.push(`${at}: only a Gemini API date is an earliest date`);
    if (/<td[^>]*>(active|deprecated|retired)<\/td>/.test(main)) errors.push(`${at}: shows a status beside a shutdown date`);
    const rows = (main.match(/<tr data-vendor=/g) || []).length;
    if (rows !== list.length) errors.push(`${at}: ${rows} rows, the registry has ${list.length} entries`);
    for (const m of list) {
      if (!main.includes(esc(m.notes))) errors.push(`${at}: no registry note for ${m.id}`);
      if (!main.includes(`href="${esc(m.source_url)}"`) || !main.includes(`<time datetime="${m.fetched_at}">`)) errors.push(`${at}: no source or read date for ${m.id}`);
      if (m.replacement_id && !main.includes(`>${esc(m.replacement_id)}<`)) errors.push(`${at}: no replacement for ${m.id}`);
    }
    const own = text(main.replace(/<blockquote\b[\s\S]*?<\/blockquote>/g, ' '));
    const gone = own.match(/\bshuts? down\b|no longer|stops? working|will break/i);
    if (gone) errors.push(`${at}: says "${gone[0]}"; the registry records only what a vendor listed`);
    if (!index.includes(`${at}"`)) errors.push(`${at}: not linked from /shutdowns/`);
    if (!llms.includes(`${at})`)) errors.push(`${at}: not in llms.txt`);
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
  // ADR-0054 embargo: the page must not hint at a fix that is not released. `0.5.8` and `GHSA-` left the
  // pattern on 2026-12-05, when 0.5.8 reached PyPI and its three advisories were published; every page
  // footer now names the engine release it was built from.
  if (fs.existsSync(sec) && /advisor(y|ies) (is|are) (pending|coming)|audit|unfixed|pending fix/i.test(text(read(sec)))) errors.push('ADR-0054: the security page mentions a pending fix or audit');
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
  eq(copy.c13When(44), 'Shuts down in 44 days', 'C13 N>1');
  eq(copy.c13When(2), 'Shuts down in 2 days', 'C13 N=2');
  eq(copy.c13When(1), 'Shuts down tomorrow', 'C13 N=1');
  eq(copy.c13When(0), 'Shuts down today', 'C13 N=0');
  eq(copy.c13When(-3), 'Date passed', 'C13 past');
  eq(copy.modelAnswer('x', null, null), 'x has no announced shutdown date.', 'S6 none');
  eq(copy.modelAnswer('x', '2026-11-28', -3), 'The shutdown date of x was 28 Nov 2026.', 'S6 past');
  eq(copy.modelAnswer('x', '2027-01-14', 44), 'x shuts down on 14 Jan 2027.', 'S6 future');
  eq(copy.modelTitle('x', null), 'x retirement date: none announced | Modelpin', 'S1 title');

  // MP-505: a Google date names the service that set it, before and after the day
  const vertex = { name: 'Vertex AI', earliest: false };
  const gemini = { name: 'Gemini API', earliest: true };
  eq(copy.c13When(27, vertex), 'Vertex AI shutdown in 27 days', 'C13 Vertex AI, N>1');
  eq(copy.c13When(1, vertex), 'Vertex AI shutdown tomorrow', 'C13 Vertex AI, N=1');
  eq(copy.c13When(0, vertex), 'Vertex AI shutdown today', 'C13 Vertex AI, N=0');
  eq(copy.c13When(73, gemini), 'Earliest shutdown in 73 days', 'C13 Gemini API');
  eq(copy.modelAnswer('x', '2027-01-28', 27, vertex), 'The shutdown date of x on Vertex AI is 28 Jan 2027.', 'S6 Vertex AI');
  eq(copy.modelAnswer('x', '2027-05-07', 126, gemini), 'The earliest shutdown date of x on the Gemini API is 7 May 2027.', 'S6 Gemini API');
  eq(copy.modelTitle('x', '2027-01-28', vertex), 'x retirement date on Vertex AI: 28 Jan 2027 | Modelpin', 'S1 title, Vertex AI');
  eq(copy.modelTitle('x', '2027-05-07', gemini), 'x earliest retirement date: 7 May 2027 | Modelpin', 'S1 title, Gemini API');
  eq(copy.C17_NEXT('2027-01-28', 'x', vertex)[1], '28 Jan 2027, x on Vertex AI', 'C17 next, Vertex AI');
  eq(copy.C17_NEXT('2027-05-07', 'x', gemini)[1], '7 May 2027 at the earliest, x on the Gemini API', 'C17 next, Gemini API');
  eq(copy.c13When(-1, vertex), 'Date passed', 'C13 Vertex AI, past');
  eq(copy.modelAnswer('x', '2027-01-28', -1, vertex), 'The shutdown date of x on Vertex AI was 28 Jan 2027.', 'S6 Vertex AI, past');
  eq(copy.modelAnswer('x', '2027-05-07', -1, gemini), 'The earliest shutdown date of x on the Gemini API was 7 May 2027.', 'S6 Gemini API, past');
  eq(copy.C13_REPLACEMENT('r', 'Gemini API'), 'Replacement on the Gemini API: r', 'C13 replacement from the other page');
  eq(copy.C13_READ('2026-11-27', 'h', true), 'Date read 27 Nov 2026 from h', 'C13 only the date is from this page');

  // MP-472: the shutdown date pages, before, on and after the day
  const one = [{ name: 'OpenAI', ids: ['a', 'b'], earliest: false }];
  const two = [...one, { name: 'Vertex AI', ids: ['c'], earliest: false }];
  const api = [{ name: 'Gemini API', ids: ['d'], earliest: true }];
  eq(copy.DAY_HEAD(one, '2027-01-14'), 'The Modelpin registry has two OpenAI model ids listed for shutdown on 14 January 2027.', 'day head');
  eq(copy.DAY_HEAD(two, '2027-01-14'), 'The Modelpin registry has two OpenAI model ids and one Vertex AI model id listed for shutdown on 14 January 2027.', 'day head, two vendors');
  eq(copy.DAY_HEAD(api, '2027-05-07'), 'The Modelpin registry has one Gemini API model id with 7 May 2027 as its earliest shutdown date.', 'day head, earliest date');
  eq(copy.DAY_HEAD([...one, ...api], '2027-05-07'), 'The Modelpin registry has two OpenAI model ids listed for shutdown on 7 May 2027 and one Gemini API model id with that day as its earliest shutdown date.', 'day head, both kinds');
  eq(copy.DAY_WHEN(2, '2027-01-12'), 'This page was built on 12 Jan 2027, 2 days before that date.', 'day when, N=2');
  eq(copy.DAY_WHEN(1, '2027-01-13'), 'This page was built on 13 Jan 2027, 1 day before that date.', 'day when, N=1');
  eq(copy.DAY_WHEN(0, '2027-01-14'), 'This page was built on 14 Jan 2027, the day itself.', 'day when, N=0');
  eq(copy.DAY_WHEN(-1, '2027-01-15'), "That day has passed. The date alone does not show whether an id still answers; the registry note has what the vendor's page said when it was read.", 'day when, past');
  eq(copy.DAY_REPLACEMENT(['r'], 0), 'Replacement in the registry: r.', 'day replacement, one');
  eq(copy.DAY_REPLACEMENT(['r', 's'], 0), 'Replacements are in the table.', 'day replacement, two would read as pairs');
  eq(copy.DAY_REPLACEMENT([], 1), 'No replacement in the registry; see the note.', 'day replacement, none');
  eq(copy.dayTitle(one, '2027-01-14', ['a', 'b']), 'OpenAI shutdown date 14 January 2027: a, b | Modelpin', 'day title');
  eq(copy.dayTitle(api, '2027-05-07', ['d']), 'Gemini API earliest shutdown date 7 May 2027: d | Modelpin', 'day title, earliest date');
  const long = copy.dayTitle(two, '2027-09-14', ['x'.repeat(40), 'y'.repeat(41)]);
  if (long.length > 90) errors.push(`day title: ${long.length} characters, the limit is 90`);

  // W-01..W-03 (security assessment 2026-12): engine text is data, never markup.
  const safe = await import('../src/lib/safe-html.ts');
  const { Marked, Renderer } = await import('marked');
  const md = new Marked({ gfm: true });
  const r = new Renderer();
  r.html = (t) => safe.rawHtmlAsText(t.text);
  md.use({ renderer: r });
  const hostile = [
    '<meta http-equiv="refresh" content="0;url=https://evil.example/">',
    '<a href="https://evil.example/">phish</a>',
    '<form action="https://evil.example/"><input name=q></form>',
    'text <img src=x onerror=alert(1)> more',
    '<!-- mp:smoke -->',
    '<script>alert(1)</script>',
  ].join('\n\n');
  const out = md.parse(hostile);
  for (const live of ['<meta', '<a href="https://evil', '<form', '<img', '<script', 'mp:smoke']) {
    if (out.includes(live)) errors.push(`W-01: raw HTML rendered live: ${live}`);
  }
  if (!out.includes('&lt;a href=&quot;https://evil.example/&quot;&gt;phish&lt;/a&gt;')) errors.push('W-01: raw HTML not shown as text');
  const ld = safe.jsonForScript({ name: '</script><meta http-equiv=refresh content="0;url=x">&' });
  if (/[<>&]/.test(ld)) errors.push(`W-02: JSON-LD keeps a raw < > or &: ${ld}`);
  eq(JSON.parse(ld).name, '</script><meta http-equiv=refresh content="0;url=x">&', 'W-02 round trip');
  eq(safe.safeHttpUrl('javascript:alert(1)'), null, 'W-03 javascript: url');
  eq(safe.safeHttpUrl('https://platform.openai.com/docs'), 'https://platform.openai.com/docs', 'W-03 https url');
  return errors;
}


/**
 * W-01..W-04 (security assessment 2026-12): what the CSP cannot stop must not be in the build.
 * Every page carries the same strict CSP before any script or stylesheet, and no page holds a
 * redirect, a base override, a frame, a plugin, a javascript:/data: link, a form that posts off
 * the site, or a JSON-LD block that is not plain JSON.
 */
export function engineText() {
  const errors = [];
  const ALLOWED_HOSTS = ['https://modelpin.goatcounter.com'];
  for (const f of walk(DIST, ['.html'])) {
    const h = read(f);
    const where = rel(f);
    const csps = [...h.matchAll(/<meta http-equiv="content-security-policy" content="([^"]*)"/gi)];
    // count every spelling, so an injected second policy with other quoting is not missed
    const anyCsp = (h.match(/http-equiv\s*=\s*["']?content-security-policy/gi) || []).length;
    if (csps.length !== 1 || anyCsp !== 1) errors.push(`${where}: ${anyCsp} CSP meta tags (want exactly 1)`);
    if (csps.length) {
      const policy = csps[0][1].replace(/&#39;/g, "'");
      const d = Object.fromEntries(policy.split(';').map((x) => x.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));
      for (const [k, want] of [['default-src', "'self'"], ['script-src', "'self'"], ['object-src', "'none'"], ['base-uri', "'self'"], ['form-action', "'self'"]]) {
        if (!d[k] || d[k].join(' ') !== want) errors.push(`${where}: CSP ${k} is "${(d[k] || []).join(' ')}", want ${want}`);
      }
      for (const [k, v] of Object.entries(d)) {
        for (const src of v) {
          if (/unsafe-|^\*$|^https?:$|^data:$/.test(src) && !(k === 'img-src' && src === 'data:')) errors.push(`${where}: CSP ${k} allows ${src}`);
          if (/^https?:\/\//.test(src) && !ALLOWED_HOSTS.includes(src)) errors.push(`${where}: CSP ${k} allows host ${src}`);
        }
      }
      const at = h.indexOf(csps[0][0]);
      // case-insensitive: injected markup may write <SCRIPT> or REL=STYLESHEET (CodeQL, PR #10)
      const first = h.search(/<script\b|<link[^>]+rel=["']?stylesheet/i);
      if (first !== -1 && first < at) errors.push(`${where}: a script or stylesheet comes before the CSP`);
    }
    const bad = [
      [/<meta[^>]+http-equiv="?refresh/i, 'meta refresh'],
      [/<base\b/i, '<base>'],
      [/<(?:iframe|frame|object|embed|applet)\b/i, 'frame or plugin element'],
      [/\s(?:href|src|action|formaction|xlink:href)\s*=\s*["']?\s*(?:javascript|data|vbscript):/i, 'javascript:/data: URL'],
      [/<form\b[^>]*\saction\s*=\s*["']?(?:https?:)?\/\//i, 'form posting off the site'],
    ];
    for (const [re, what] of bad) if (re.test(h)) errors.push(`${where}: ${what}`);
    for (const m of h.matchAll(/<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script\s*>/gi)) {
      if (/[<>]/.test(m[1])) errors.push(`${where}: JSON-LD holds a raw < or >`);
      try { JSON.parse(m[1]); } catch { errors.push(`${where}: JSON-LD is not valid JSON`); }
    }
  }
  return errors;
}
