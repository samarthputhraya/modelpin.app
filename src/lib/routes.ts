// Every page the site builds, for sitemap.xml, with a last-modified date taken from data.
import { build, newestRead, registry, modelPath } from './site';

export type Route = { path: string; lastmod: string };

/** Pages built by later slices are added here as they land. */
const STATIC: string[] = ['/'];

export function routes(): Route[] {
  const newest = newestRead(registry.entries);
  const out: Route[] = [{ path: '/registry/', lastmod: newest }];
  for (const v of registry.vendors) {
    out.push({ path: `/registry/${v.id}/`, lastmod: newestRead(registry.entries.filter((e) => e.vendor === v.id)) });
  }
  for (const p of registry.pages) {
    out.push({ path: modelPath(p.vendor, p.slug), lastmod: registry.entries.find((e) => e.id === p.entry)!.fetchedAt });
  }
  for (const path of STATIC) out.push({ path, lastmod: build.buildDate });
  return out;
}
