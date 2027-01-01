// Every page the site builds, for sitemap.xml, with a last-modified date taken from data.
import { build, dayPath, newestRead, registry, modelPath } from './site';
import { C22_FACTS } from './copy';
import docs from '../data/generated/docs.json';

export type Route = { path: string; lastmod: string };

/** Pages built by later slices are added here as they land. */
const STATIC: string[] = ['/', '/about/', '/security/', '/privacy/', '/legal/', '/accessibility/', '/canary/'];

export function routes(): Route[] {
  const newest = newestRead(registry.entries);
  const out: Route[] = [{ path: '/registry/', lastmod: newest }];
  for (const v of registry.vendors) {
    out.push({ path: `/registry/${v.id}/`, lastmod: newestRead(registry.entries.filter((e) => e.vendor === v.id)) });
  }
  for (const p of registry.pages) {
    out.push({ path: modelPath(p.vendor, p.slug), lastmod: registry.entries.find((e) => e.id === p.entry)!.fetchedAt });
  }
  out.push({ path: '/shutdowns/', lastmod: newest });
  for (const d of registry.days) {
    out.push({ path: dayPath(d.date), lastmod: newestRead(registry.entries.filter((e) => e.retiredAt === d.date)) });
  }
  for (const path of STATIC) out.push({ path, lastmod: build.buildDate });
  for (const p of docs.pages) out.push({ path: p.path, lastmod: build.buildDate });
  for (const r of docs.reports) out.push({ path: r.path, lastmod: r.published });
  out.push({ path: '/reports/', lastmod: [...docs.reports].map((r) => r.published).sort().at(-1)! });
  out.push({ path: '/changelog/', lastmod: docs.releases[0].date });
  if (build.buildDate <= C22_FACTS.date) out.push({ path: '/paid-check/', lastmod: build.buildDate });
  return out;
}
