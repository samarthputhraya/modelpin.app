// A viewport screenshot of one built page, for a quick visual check.
// Usage: node scripts/shot.mjs <site path> <width> <height> <out.png> [scrollY]
import { serve, base } from './serve.mjs';
import { launch, newTab } from '../gates/probe.mjs';

const [, , p = '/', w = '1440', h = '900', out = 'shot.png', y = '0'] = process.argv;
const server = await serve(4339);
const { cdp, close } = await launch(9339);
try {
  const mobile = Number(w) < 760;
  const tab = await newTab(cdp, { width: Number(w), height: Number(h), dpr: mobile ? 2 : 1, mobile });
  await tab.goto(`http://127.0.0.1:4339${base().slice(0, -1)}${p}`);
  if (Number(y)) { await tab.evalJs((yy) => scrollTo(0, yy), Number(y)); await new Promise((r) => setTimeout(r, 300)); }
  await tab.shot(out);
  await tab.close();
} finally { close(); server.close(); }
