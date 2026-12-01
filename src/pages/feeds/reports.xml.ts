// Atom feed of Reports (spec 7.3), newest run first.
import type { APIContext } from 'astro';
import { docs } from '../../lib/markdown';
import { absolute } from '../../lib/site';
import { L, REPORT_RUN } from '../../lib/copy';
import { fmtDate } from '../../lib/fmt.ts';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }: APIContext) {
  const self = absolute('/feeds/reports.xml', site);
  const reports = [...docs.reports].sort((a, b) => b.runDate.localeCompare(a.runDate));
  const entries = reports.map((r) => {
    const url = absolute(r.path, site);
    return `  <entry>
    <title>${esc(r.title)}</title>
    <id>${esc(url)}</id>
    <link href="${esc(url)}"/>
    <updated>${r.runDate}T00:00:00Z</updated>
    <summary>${esc(REPORT_RUN(fmtDate(r.runDate)))}</summary>
  </entry>`;
  });
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(L.reportsFeed)}</title>
  <id>${esc(self)}</id>
  <link rel="self" href="${esc(self)}"/>
  <link href="${esc(absolute('/reports/', site))}"/>
  <updated>${reports[0].runDate}T00:00:00Z</updated>
  <author><name>Modelpin</name></author>
${entries.join('\n')}
</feed>
`;
  return new Response(xml, { headers: { 'content-type': 'application/atom+xml' } });
}
