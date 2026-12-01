import type { APIContext } from 'astro';
import { absolute } from '../lib/site';
import { routes } from '../lib/routes';

export function GET({ site }: APIContext) {
  const urls = routes()
    .map((r) => `  <url><loc>${absolute(r.path, site)}</loc><lastmod>${r.lastmod}</lastmod></url>`)
    .join('\n');
  const xml = `<?xml version="1.0" encoding="utf-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`;
  return new Response(xml, { headers: { 'content-type': 'application/xml' } });
}
