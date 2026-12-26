// Where each navigation target points. A page the site does not build yet points at the same
// document in the engine repository at the release tag, so no link is ever broken; when a slice
// builds the page, its entry here switches to the local path.
import { build, href } from './site';
import { C22_FACTS } from './copy';

/** the paid-check page exists until the shutdown it is about (ADR-0056) */
export const paidOn = build.buildDate <= C22_FACTS.date;

const tagDoc = (path: string) => `${build.engineAtTag}/${path}`;

export type NavLink = { label: string; url: string; external?: boolean };

const local = (label: string, path: string): NavLink => ({ label, url: href(path) });
const remote = (label: string, url: string): NavLink => ({ label, url, external: true });

export const LINKS = {
  home: local('Home', '/'),
  registry: local('Registry', '/registry/'),
  openai: local('OpenAI', '/registry/openai/'),
  anthropic: local('Anthropic', '/registry/anthropic/'),
  google: local('Google', '/registry/google/'),
  all: local('All models', '/registry/'),
  byDay: local('Shutdown dates', '/shutdowns/'),
  demo: local('Run the demo', '/#try'),
  github: remote('GitHub', build.engineRepo),
  docs: local('Docs', '/docs/'),
  quickstart: local('Quickstart', '/docs/'),
  action: local('GitHub Action', '/docs/github-action/'),
  cli: local('CLI', '/docs/cli/'),
  method: local('Method', '/method/'),
  reports: local('Reports', '/reports/'),
  changelog: local('Changelog', '/changelog/'),
  howItDecides: local('How a check decides', '/docs/how-it-works/'),
  canary: local('Daily canary', '/canary/'),
  security: local('Security', '/security/'),
  about: local('About', '/about/'),
  paid: local('Paid migration check', '/paid-check/'),
  privacy: local('Privacy', '/privacy/'),
  legal: local('Legal', '/legal/'),
  a11y: local('Accessibility', '/accessibility/'),
} satisfies Record<string, NavLink>;

export const HEADER = [LINKS.registry, LINKS.docs, LINKS.reports, LINKS.method, LINKS.changelog];

export const FOOTER: { head: string; links: NavLink[] }[] = [
  { head: 'Product', links: [LINKS.quickstart, LINKS.action, LINKS.cli] },
  { head: 'Registry', links: [LINKS.all, LINKS.byDay, LINKS.openai, LINKS.anthropic, LINKS.google] },
  { head: 'Evidence', links: [LINKS.method, LINKS.reports, LINKS.canary] },
  { head: 'Project', links: [LINKS.about, ...(paidOn ? [LINKS.paid] : []), LINKS.security, LINKS.changelog] },
];

export const LEGAL_LINKS = [LINKS.privacy, LINKS.legal, LINKS.a11y];
