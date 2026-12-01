// Data and helpers shared by every page. All numbers and dates come from src/data/generated/,
// written by scripts/export.py from the engine's release tag.
import build from '../data/generated/build.json';
import registry from '../data/generated/registry.json';

export { build, registry };

export type Entry = (typeof registry.entries)[number];
export type RegistryPage = (typeof registry.pages)[number];

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** A site path (starting with "/") with the deploy's base prefix. */
export const href = (path: string): string => BASE + path;

/** The absolute URL of a site path, on the configured site origin. */
export const absolute = (path: string, site: URL | undefined): string =>
  new URL(href(path), site ?? 'https://modelpin.app').toString();

export { fmtDate, fmtStamp, countWord } from './fmt.ts';

export const byId = new Map(registry.entries.map((e) => [e.id, e]));

/** The page for a registry id (an entry or an alias), if the registry has one. */
export function pageFor(id: string): RegistryPage | undefined {
  return registry.pages.find((p) => p.slug === id);
}

export const modelPath = (vendor: string, slug: string): string => `/registry/${vendor}/${slug}/`;

/** A days-left value is "soon" at 30 days or fewer (spec 5.1, --soon). */
export const isSoon = (days: number | null): boolean => days !== null && days >= 0 && days <= 30;
