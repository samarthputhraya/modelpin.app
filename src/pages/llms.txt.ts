// /llms.txt (Q20): what Modelpin is, in the published sentence, and where the plain-text pages are.
import type { APIContext } from 'astro';
import { docs } from '../lib/markdown';
import { absolute, registry } from '../lib/site';
import { C3_SENTENCE, LLMS_INTRO, REGISTRY_DESC } from '../lib/copy';

export function GET({ site }: APIContext) {
  const a = (p: string) => absolute(p, site);
  const twin = (p: string) => a(`${p.slice(0, -1)}.md`);
  const lines = [
    '# Modelpin',
    '',
    `> ${C3_SENTENCE}`,
    '',
    LLMS_INTRO,
    '',
    '## Docs',
    ...docs.pages.filter((p) => p.path.startsWith('/docs/')).map((p) => `- [${p.title}](${twin(p.path)})`),
    '',
    '## Method',
    ...docs.pages.filter((p) => p.path.startsWith('/method/')).map((p) => `- [${p.title}](${twin(p.path)})`),
    '',
    '## Reports',
    ...docs.reports.map((r) => `- [${r.title}](${twin(r.path)})`),
    '',
    '## Data',
    `- [Model retirement registry, JSON](${a('/registry.json')}): ${REGISTRY_DESC(registry.counts.entries)}`,
    `- [Shutdown dates, Atom](${a('/feeds/retirements.xml')})`,
    `- [Changelog](${a('/changelog.md')})`,
    '',
  ];
  return new Response(lines.join('\n'), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
