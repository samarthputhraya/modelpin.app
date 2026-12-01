// Atom feed of released versions (spec 7.3), newest first.
import type { APIContext } from 'astro';
import { docs } from '../../lib/markdown';
import { absolute } from '../../lib/site';
import { L, RELEASED } from '../../lib/copy';
import { fmtDate } from '../../lib/fmt.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }: APIContext) {
  const self = absolute('/feeds/changelog.xml', site);
  const page = absolute('/changelog/', site);
  const entries = docs.releases.map((r) => {
    const url = `${page}#${r.version.replace(/\./g, '')}`;
    return `  <entry>
    <title>modelpin ${esc(r.version)}</title>
    <id>${esc(url)}</id>
    <link href="${esc(url)}"/>
    <updated>${r.date}T00:00:00Z</updated>
    <summary>${esc(RELEASED(fmtDate(r.date)))}</summary>
  </entry>`;
  });
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(L.changelogFeed)}</title>
  <id>${esc(self)}</id>
  <link rel="self" href="${esc(self)}"/>
  <link href="${esc(page)}"/>
  <updated>${docs.releases[0].date}T00:00:00Z</updated>
  <author><name>Modelpin</name></author>
${entries.join('\n')}
</feed>
`;
  return new Response(xml, { headers: { 'content-type': 'application/atom+xml' } });
}
