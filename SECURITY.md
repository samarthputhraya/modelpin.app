# Security Policy

This repository builds and deploys the website at [modelpin.app](https://modelpin.app). The
Modelpin engine, CLI and GitHub Action live in
[samarthputhraya/modelpin](https://github.com/samarthputhraya/modelpin) and have their own
[security policy](https://github.com/samarthputhraya/modelpin/blob/main/SECURITY.md).

## Supported versions

Only the live site is supported: `main`, as deployed to GitHub Pages. There are no versioned
releases of the site.

## Reporting a vulnerability

**Please do not open a public issue for a security problem.**

Report it privately through GitHub's
**[private vulnerability reporting](https://github.com/samarthputhraya/modelpin.app/security/advisories/new)**
(the "Report a vulnerability" button on this repository's *Security and quality* tab). Include:

- the page or file affected, and what an attacker can make it do,
- steps to reproduce,
- the browser and version, if the problem depends on one.

If the problem is in the engine, the CLI or the Action, report it on the
[engine repository](https://github.com/samarthputhraya/modelpin/security/advisories/new) instead.

We aim to acknowledge a report within **72 hours**. We credit reporters unless you prefer not to
be named.

## In scope

- The pages, scripts and files served from `modelpin.app` and `www.modelpin.app`.
- This repository's build and deploy workflows, and anything they publish.

## Out of scope

- GitHub Pages itself, and GitHub's own infrastructure: report those to
  [GitHub's bug bounty](https://bounty.github.com/).
- Automated scans with no demonstrated impact, missing headers that GitHub Pages does not let a
  site set, and denial of service.

Please test against a local build rather than the live site wherever you can: `npm ci`,
`npm run build`, then `npm run serve` (the [README](README.md) lists what the build needs).
