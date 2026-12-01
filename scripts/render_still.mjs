// The balance's stills (spec 7.2): rendered at build from the same scene the page animates, one
// per scenario, as transparent WebP in dist/balance/. Runs after `astro build`.
import fs from 'node:fs';
import path from 'node:path';
import { serve, base } from './serve.mjs';
import { launch, newTab } from '../gates/probe.mjs';

const DIST = path.resolve(import.meta.dirname, '..', 'dist');
const server = await serve(4338);
const { cdp, close } = await launch(9338);
try {
  const tab = await newTab(cdp, { width: 1440, height: 900 });
  await tab.goto(`http://127.0.0.1:4338${base()}?render-still`);
  let stills = null;
  for (let i = 0; i < 120 && !stills; i++) {
    stills = await tab.evalJs(() => window.__stills || null);
    if (!stills) await new Promise((r) => setTimeout(r, 500));
  }
  if (!stills) throw new Error('the page did not render the stills');
  fs.mkdirSync(path.join(DIST, 'balance'), { recursive: true });
  for (const [k, v] of Object.entries(stills)) {
    const data = v.image.replace(/^data:image\/webp;base64,/, '');
    if (data === v.image) throw new Error(`${k}: the browser did not encode WebP`);
    fs.writeFileSync(path.join(DIST, 'balance', `${k}.webp`), Buffer.from(data, 'base64'));
    const [[lx, ly], [rx, ry]] = v.anchors;
    console.log(`still ${k}: ${Math.round(Buffer.from(data, 'base64').length / 1024)} KB, pans at ${(lx * 100).toFixed(1)}%/${(ly * 100).toFixed(1)}% and ${(rx * 100).toFixed(1)}%/${(ry * 100).toFixed(1)}%`);
  }
  fs.writeFileSync(path.join(DIST, 'balance', 'anchors.json'), JSON.stringify(Object.fromEntries(Object.entries(stills).map(([k, v]) => [k, v.anchors]))));
  await tab.close();
} finally {
  close();
  server.close();
}
