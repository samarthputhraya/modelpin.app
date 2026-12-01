// Raster sizes of the icon (spec section 4): 16, 32, 48 (favicon.ico), 180 (Apple touch, full
// bleed: iOS rounds the corners itself), 192 and 512 (the web manifest). Run after scripts/brand.py;
// the outputs are committed. Usage: node scripts/brand_png.mjs
import fs from 'node:fs';
import path from 'node:path';
import { launch, newTab } from '../gates/probe.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const BRAND = path.join(ROOT, 'public', 'brand');
const svg = fs.readFileSync(path.join(BRAND, 'icon.svg'), 'utf8');
const square = svg.replace('rx="23"', 'rx="0"');
const jobs = [
  { size: 16, file: 'icon-16.png', svg }, { size: 32, file: 'icon-32.png', svg }, { size: 48, file: 'icon-48.png', svg },
  { size: 180, file: 'apple-touch-icon.png', svg: square }, { size: 192, file: 'icon-192.png', svg }, { size: 512, file: 'icon-512.png', svg },
];

const { cdp, close } = await launch(9341);
const png = {};
try {
  const tab = await newTab(cdp, { width: 600, height: 600 });
  await tab.send('Emulation.setDefaultBackgroundColorOverride', { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const j of jobs) {
    const html = `<!doctype html><body style="margin:0"><img width="${j.size}" height="${j.size}" src="data:image/svg+xml;base64,${Buffer.from(j.svg).toString('base64')}">`;
    await tab.goto(`data:text/html;base64,${Buffer.from(html).toString('base64')}`);
    const r = await tab.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: j.size, height: j.size, scale: 1 } });
    png[j.size] = Buffer.from(r.data, 'base64');
    fs.writeFileSync(path.join(BRAND, j.file), png[j.size]);
  }
  await tab.close();
} finally { close(); }

// favicon.ico: an ICO directory holding the 16, 32 and 48 px PNGs
const sizes = [16, 32, 48];
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(s, e); head.writeUInt8(s, e + 1); head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(png[s].length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += png[s].length;
});
fs.writeFileSync(path.join(ROOT, 'public', 'favicon.ico'), Buffer.concat([head, ...sizes.map((s) => png[s])]));
console.log(`brand: ${jobs.map((j) => j.file).join(', ')} and favicon.ico`);
