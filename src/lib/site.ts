// Data and helpers shared by every page. All numbers and dates come from src/data/generated/,
// written by scripts/export.py from the engine's release tag.
import build from '../data/generated/build.json';
import registry from '../data/generated/registry.json';
import demo from '../data/generated/demo.json';
import canary from '../data/generated/canary.json';
import scan from '../data/generated/scan.json';

export { build, registry, demo, canary, scan };

export type Entry = (typeof registry.entries)[number];
export type RegistryPage = (typeof registry.pages)[number];

const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');

/** A site path (starting with "/") with the deploy's base prefix. */
export const href = (path: string): string => BASE + path;

/** The absolute URL of a site path, on the configured site origin. */
export const absolute = (path: string, site: URL | undefined): string =>
  new URL(href(path), site ?? 'https://modelpin.app').toString();

export { fmtDate, fmtDateLong, fmtStamp, countWord } from './fmt.ts';

export const byId = new Map(registry.entries.map((e) => [e.id, e]));

/** The page for a registry id (an entry or an alias), if the registry has one. */
export function pageFor(id: string): RegistryPage | undefined {
  return registry.pages.find((p) => p.slug === id);
}

export const modelPath = (vendor: string, slug: string): string => `/registry/${vendor}/${slug}/`;

/** One shutdown date and what the registry has for it (scripts/export.py groups them). */
export type ShutdownDay = (typeof registry.days)[number];

export const dayPath = (date: string): string => `/shutdowns/${date}/`;

/** The page of a shutdown date, if that date has one (dates before the first such page do not). */
export const dayFor = (date: string | null): ShutdownDay | undefined => registry.days.find((d) => d.date === date);

/** Registry order: upcoming shutdowns soonest first, then undated, then past shutdowns newest first. */
export function byShutdown(list: Entry[]): Entry[] {
  const rank = (e: Entry) => (e.daysLeft === null ? 1 : e.daysLeft >= 0 ? 0 : 2);
  return [...list].sort((a, b) => {
    const r = rank(a) - rank(b);
    if (r) return r;
    if (rank(a) === 0) return a.daysLeft! - b.daysLeft! || a.id.localeCompare(b.id);
    if (rank(a) === 2) return b.daysLeft! - a.daysLeft! || a.id.localeCompare(b.id);
    return a.id.localeCompare(b.id);
  });
}

/** The newest read date among entries. */
export const newestRead = (list: Entry[]): string => list.map((e) => e.fetchedAt).sort().at(-1)!;

/** Text models (no image or audio modality) shutting down today or later, soonest first. */
export const upcomingText = (): Entry[] =>
  byShutdown(registry.entries.filter((e) => !e.modality && e.daysLeft !== null && e.daysLeft >= 0));

/** E3: the first date within 14 days on which 3 or more registry entries shut down, if any. */
export function wave(): { date: string; count: number } | null {
  const counts = new Map<string, number>();
  for (const e of registry.entries) {
    if (e.retiredAt && e.daysLeft !== null && e.daysLeft >= 0 && e.daysLeft <= 14) {
      counts.set(e.retiredAt, (counts.get(e.retiredAt) ?? 0) + 1);
    }
  }
  const hit = [...counts].filter(([, n]) => n >= 3).sort(([a], [b]) => a.localeCompare(b))[0];
  return hit ? { date: hit[0], count: hit[1] } : null;
}

/** A days-left value is "soon" at 30 days or fewer (spec 5.1, --soon). */
export const isSoon = (days: number | null): boolean => days !== null && days >= 0 && days <= 30;
