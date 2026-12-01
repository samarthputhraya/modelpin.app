// /.well-known/security.txt (decision H6): GitHub's private report form, the policy page, and an
// expiry 180 days after the build. A route parameter, because Astro skips dot-folders in pages/.
import type { APIContext } from 'astro';
import { absolute, build } from '../../lib/site';

export function getStaticPaths() {
  return [{ params: { wellknown: '.well-known' } }];
}

export function GET({ site }: APIContext) {
  const expires = new Date(Date.parse(`${build.buildDate}T00:00:00Z`) + 180 * 86400000).toISOString().replace('.000', '');
  const body = [
    `Contact: ${build.engineRepo}/security/advisories/new`,
    `Expires: ${expires}`,
    'Preferred-Languages: en',
    `Canonical: ${absolute('/.well-known/security.txt', site)}`,
    `Policy: ${absolute('/security/', site)}`,
    '',
  ].join('\n');
  return new Response(body, { headers: { 'content-type': 'text/plain' } });
}
