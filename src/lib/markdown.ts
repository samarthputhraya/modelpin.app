// Renders the release's Markdown (README sections, docs/*.md, Reports, CHANGELOG) for the site
// (spec 7.3, decision C2). Links between documents the site renders point at their site pages;
// every other relative link points at the file in the engine repository at the release tag.
// Headings get GitHub-style ids and never skip a level (Q7); images become links, so a page never
// loads a third-party image; tables scroll inside their own box (Q9).
import { Marked, Renderer, type Token, type Tokens } from 'marked';
import docs from '../data/generated/docs.json';
import { build } from './site';
import { rawHtmlAsText } from './safe-html';

export { docs };

/** GitHub's heading anchor: lower case, punctuation dropped, spaces to hyphens. */
export function slug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

const headingsOf = (md: string): string[] => {
  const out: string[] = [];
  let fence = false;
  for (const line of md.split('\n')) {
    if (line.startsWith('```')) fence = !fence;
    const m = !fence && line.match(/^#{1,6}\s+(.*)$/);
    if (m) out.push(slug(m[1].replace(/[`*_]/g, '')));
  }
  return out;
};

/** Every page and its anchors, to send a link to where the site shows its target. */
const FILE_PAGE = new Map<string, string>([
  ['CHANGELOG.md', '/changelog/'],
  ['SECURITY.md', '/security/'],
  ...docs.pages.filter((p) => p.source !== 'README.md').map((p) => [p.source, p.path] as [string, string]),
  ...docs.reports.map((r) => [r.source, r.path] as [string, string]),
]);
const README_ANCHOR = new Map<string, string>();
for (const p of docs.pages.filter((x) => x.source === 'README.md')) {
  for (const t of (p as { sections?: string[] }).sections ?? []) README_ANCHOR.set(slug(t), p.path);
  for (const a of headingsOf(p.md)) if (!README_ANCHOR.has(a)) README_ANCHOR.set(a, p.path);
}
// anchors the release spells differently from the site (the export's text overrides)
README_ANCHOR.set('try-it-in-30-seconds-offline', `${README_ANCHOR.get('try-it-offline')}#try-it-offline`);

const ENGINE = `${build.engineRepo}/blob/${build.tag}/`;
const ENGINE_TREE = `${build.engineRepo}/tree/${build.tag}/`;

function normalize(path: string): string {
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (part === '..') out.pop();
    else if (part && part !== '.') out.push(part);
  }
  return out.join('/');
}

/** Where a link in `source` (a path in the engine repo) should point on the site. */
export function resolveLink(href: string, source: string, base: (p: string) => string): string {
  if (/^(https?:|mailto:)/.test(href)) return href;
  const [path, anchor] = href.split('#');
  if (!path) {
    if (source !== 'README.md') return href;
    const hit = README_ANCHOR.get(anchor);
    if (!hit) return `${ENGINE}README.md#${anchor}`;
    return base(hit.includes('#') ? hit : `${hit}#${anchor}`);
  }
  const dir = source.includes('/') ? source.slice(0, source.lastIndexOf('/') + 1) : '';
  const target = normalize(dir + path);
  if (target === 'README.md') {
    const hit = anchor ? README_ANCHOR.get(anchor) : undefined;
    if (hit) return base(hit.includes('#') ? hit : `${hit}#${anchor}`);
    return `${ENGINE}README.md${anchor ? `#${anchor}` : ''}`;
  }
  const page = FILE_PAGE.get(target);
  if (page) return base(`${page}${anchor ? `#${anchor}` : ''}`);
  const isDir = path.endsWith('/') || !/\.[A-Za-z0-9]+$/.test(target);
  return `${isDir ? ENGINE_TREE : ENGINE}${target}${anchor ? `#${anchor}` : ''}`;
}

/** Rendered inline HTML as plain text. Astro escapes it again where it is printed, so the entities go
 * back to characters here; `&amp;` last, or "&amp;lt;" would become "<". */
const plain = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export type Heading = { depth: number; text: string; id: string };

/** Render one document. `source` is its path in the engine repo (for links). */
export function render(md: string, source: string, base: (p: string) => string): { html: string; headings: Heading[] } {
  const marked = new Marked({ gfm: true });
  const tokens = marked.lexer(md);
  // headings: the shallowest becomes h2 (the page owns the h1), and none skips a level
  const heads: Tokens.Heading[] = [];
  marked.walkTokens(tokens, (t: Token) => {
    if (t.type === 'heading') heads.push(t as Tokens.Heading);
    if (t.type === 'link') (t as Tokens.Link).href = resolveLink((t as Tokens.Link).href, source, base);
    if (t.type === 'image') {
      const img = t as Tokens.Image;
      Object.assign(img, { type: 'link', href: resolveLink(img.href, source, base), tokens: [{ type: 'text', raw: img.text, text: img.text }] });
    }
  });
  const min = Math.min(...heads.map((h) => h.depth), 6);
  let prev = 1;
  for (const h of heads) {
    const d = Math.max(2, Math.min(h.depth - min + 2, prev + 1));
    h.depth = d;
    prev = d;
  }
  const seen = new Map<string, number>();
  const headings: Heading[] = [];
  const renderer = new Renderer();
  renderer.heading = function (this: Renderer, token: Tokens.Heading) {
    const inner = this.parser.parseInline(token.tokens);
    const base0 = slug(token.text.replace(/[`*_]/g, ''));
    const n = seen.get(base0) ?? 0;
    seen.set(base0, n + 1);
    const id = n ? `${base0}-${n}` : base0;
    headings.push({ depth: token.depth, text: plain(inner), id });
    return `<h${token.depth} id="${id}">${inner}</h${token.depth}>\n`;
  };
  renderer.table = function (this: Renderer, token: Tokens.Table) {
    return `<div class="tbl">${Renderer.prototype.table.call(this, token)}</div>\n`;
  };
  // column alignment as a class: `align` is obsolete HTML, and an inline style would break the CSP
  renderer.tablecell = function (this: Renderer, token: Tokens.TableCell) {
    const tag = token.header ? 'th' : 'td';
    const cls = token.align ? ` class="al-${token.align}"` : '';
    return `<${tag}${cls}>${this.parser.parseInline(token.tokens)}</${tag}>\n`;
  };
  // Raw HTML in a release document is shown as text, never rendered (security assessment
  // 2026-12, W-01): the CSP stops script, but not a link, a form or a meta refresh.
  renderer.html = function (token: Tokens.HTML | Tokens.Tag) {
    return rawHtmlAsText(token.text);
  };
  renderer.code = function (this: Renderer, token: Tokens.Code) {
    const esc = token.text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return `<pre class="code" tabindex="0"><code>${esc}</code></pre>\n`;
  };
  marked.use({ renderer });
  const html = marked.parser(tokens);
  return { html, headings };
}
