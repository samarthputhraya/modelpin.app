// Where each navigation target points. A page the site does not build yet points at the same
// document in the engine repository at the release tag, so no link is ever broken; when a slice
// builds the page, its entry here switches to the local path.
import { build, href } from './site';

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
  demo: local('Run the demo', '/#try'),
  github: remote('GitHub', build.engineRepo),
  docs: remote('Docs', tagDoc('README.md')),
  quickstart: remote('Quickstart', tagDoc('README.md#install')),
  action: remote('GitHub Action', tagDoc('README.md#run-it-in-ci-github-action')),
  cli: remote('CLI', tagDoc('README.md#cli-reference')),
  method: remote('Method', tagDoc('docs/how-it-works.md')),
  reports: remote('Reports', `${build.engineRepo}/tree/${build.tag}/docs/reports`),
  changelog: remote('Changelog', tagDoc('CHANGELOG.md')),
  howItDecides: remote('How a check decides', tagDoc('docs/how-it-works.md')),
  canary: remote('Daily canary', 'https://samarthputhraya.github.io/Modelpin/canary/'),
  security: remote('Security', tagDoc('SECURITY.md')),
} satisfies Record<string, NavLink>;

export const HEADER = [LINKS.registry, LINKS.docs, LINKS.reports, LINKS.method, LINKS.changelog];

export const FOOTER: { head: string; links: NavLink[] }[] = [
  { head: 'Product', links: [LINKS.quickstart, LINKS.action, LINKS.cli] },
  { head: 'Registry', links: [LINKS.all, LINKS.openai, LINKS.anthropic, LINKS.google] },
  { head: 'Evidence', links: [LINKS.method, LINKS.reports, LINKS.canary] },
  { head: 'Project', links: [LINKS.security, LINKS.changelog] },
];
