import type { APIContext } from 'astro';
import { absolute } from '../lib/site';

export function GET({ site }: APIContext) {
  return new Response(`User-agent: *\nAllow: /\n\nSitemap: ${absolute('/sitemap.xml', site)}\n`, {
    headers: { 'content-type': 'text/plain' },
  });
}
