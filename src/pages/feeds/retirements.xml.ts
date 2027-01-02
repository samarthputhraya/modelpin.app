// Atom feed of shutdown dates: one entry per registry entry with a date, newest read first.
import type { APIContext } from 'astro';
import { C13_NO_REPLACEMENT, C13_READ, C13_REPLACEMENT, FEED_TITLE, modelAnswer } from '../../lib/copy';
import { absolute, newestRead, registry, modelPath } from '../../lib/site';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function GET({ site }: APIContext) {
  const dated = registry.entries
    .filter((e) => e.retiredAt)
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt) || a.retiredAt!.localeCompare(b.retiredAt!));
  const self = absolute('/feeds/retirements.xml', site);
  const entries = dated.map((e) => {
    const url = absolute(modelPath(e.vendor, e.id), site);
    const summary = [
      e.replacementId ? C13_REPLACEMENT(e.replacementId, e.replacementOn) : C13_NO_REPLACEMENT,
      C13_READ(e.fetchedAt, e.sourceHost ?? '', !!e.replacementOn),
    ].join('. ');
    return `  <entry>
    <title>${esc(modelAnswer(e.id, e.retiredAt, e.daysLeft, e.dateOn))}</title>
    <id>${esc(url)}</id>
    <link href="${esc(url)}"/>
    <updated>${e.fetchedAt}T00:00:00Z</updated>
    <summary>${esc(summary)}.</summary>
  </entry>`;
  });
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>${esc(FEED_TITLE)}</title>
  <id>${esc(self)}</id>
  <link rel="self" href="${esc(self)}"/>
  <link href="${esc(absolute('/registry/', site))}"/>
  <updated>${newestRead(registry.entries)}T00:00:00Z</updated>
  <author><name>Modelpin</name></author>
${entries.join('\n')}
</feed>
`;
  return new Response(xml, { headers: { 'content-type': 'application/atom+xml' } });
}
