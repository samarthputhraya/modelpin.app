# modelpin.app

The source of the Modelpin website. The site is built from the Modelpin engine repository
([samarthputhraya/modelpin](https://github.com/samarthputhraya/modelpin)) at its latest release
tag: every model date, count and version on the site is read from that release at build time,
never typed into a page.

## Build

Needs Node 22.23.4 or newer, Python 3.11 or newer, Git and Google Chrome (for the gates).

```bash
npm ci
npm run build   # reads the engine's latest release tag, then builds dist/
npm run gates   # the checks that block a deploy
```

`npm run build` clones the engine into `.cache/engine`; set `ENGINE_DIR` to use a local clone.

## Licence

The code is Apache-2.0 (see `LICENSE`). The site's text and design, and the Modelpin wordmark and
icon, are copyright 2026 Samartha Puthraya and are not covered by that licence. Inter and Geist
Mono are under the SIL Open Font License 1.1 (`public/fonts/`).
