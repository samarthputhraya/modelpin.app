// A Markdown twin beside each rendered page (Q20): /docs/cli/ -> /docs/cli.md. The release's own
// Markdown, with its relative links made absolute so they work outside the site.
import type { APIContext } from 'astro';
import { docs, resolveLink } from '../lib/markdown';
import { absolute, build } from '../lib/site';
import { RELEASED } from '../lib/copy';
import { fmtDate } from '../lib/fmt.ts';

type Twin = { title: string; source: string; md: string };

export function getStaticPaths() {
  const out: { params: { twin: string }; props: Twin }[] = [];
  for (const p of docs.pages) out.push({ params: { twin: p.path.slice(1, -1) }, props: p });
  for (const r of docs.reports) out.push({ params: { twin: r.path.slice(1, -1) }, props: r });
  out.push({
    params: { twin: 'changelog' },
    props: {
      title: 'Changelog',
      source: 'CHANGELOG.md',
      md: docs.releases.map((r) => `## ${r.version}\n\n${RELEASED(fmtDate(r.date))}\n\n${r.md}`).join('\n\n'),
    },
  });
  return out;
}

export function GET({ props, site }: APIContext) {
  const { title, source, md } = props as Twin;
  const base = (p: string) => absolute(p, site);
  const body = md.replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/g, (_m, a, href, z) => a + resolveLink(href, source, base) + z);
  const text = `# ${title}\n\n> From ${source} at modelpin ${build.version}: ${build.engineAtTag}/${source}\n\n${body}\n`;
  return new Response(text, { headers: { 'content-type': 'text/markdown; charset=utf-8' } });
}
