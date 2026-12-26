// Run every gate that blocks a deploy (spec section 11). Usage:
//   node gates/run.mjs                 all gates
//   node gates/run.mjs --skip lighthouse,probe
//   node gates/run.mjs --only links
// Writes gates/out/report.json (the accessibility page reads the latest results from it).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { serve, base } from '../scripts/serve.mjs';
import { SAMPLES } from './config.mjs';
import * as S from './static.mjs';
import { balanceCheck, filterCheck, probe } from './probe.mjs';
import { lighthouse } from './lighthouse.mjs';

const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1].split(',') : null; };
const only = arg('--only');
const skip = arg('--skip') || [];
const want = (n) => (!only || only.includes(n)) && !skip.includes(n);
const OUT = path.join(S.ROOT, 'gates', 'out');
fs.mkdirSync(OUT, { recursive: true });

if (!fs.existsSync(S.DIST)) { console.error('dist/ is missing: run the build first'); process.exit(2); }

const report = { at: new Date().toISOString(), base: base(), gates: {} };
let failed = 0;
async function gate(name, fn) {
  if (!want(name)) return;
  const t0 = Date.now();
  let r;
  try { r = await fn(); } catch (e) { r = [`crashed: ${e.stack || e}`]; }
  const errors = Array.isArray(r) ? r : r.errors;
  report.gates[name] = { ok: errors.length === 0, errors, results: Array.isArray(r) ? undefined : r.results ?? r.report };
  if (errors.length) failed++;
  console.log(`${errors.length ? 'FAIL' : 'pass'}  ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  for (const e of errors.slice(0, 25)) console.log(`      ${e}`);
  if (errors.length > 25) console.log(`      ... and ${errors.length - 25} more`);
}

await gate('unit', S.unit);
await gate('digits', S.digits);
await gate('banned', S.banned);
await gate('inline', S.inline);
await gate('engine-text', S.engineText);
await gate('links', S.links);
await gate('counts', S.counts);
await gate('shutdowns', S.shutdowns);
await gate('weight', S.weight);
await gate('home', S.home);
await gate('pages', S.pages);
await gate('html-validate', () => {
  const cli = path.join(S.ROOT, 'node_modules', 'html-validate', 'bin', 'html-validate.mjs');
  const r = spawnSync(process.execPath, [cli, '--formatter', 'text', 'dist'], { cwd: S.ROOT, encoding: 'utf8' });
  return r.status === 0 ? [] : (r.stdout + r.stderr).trim().split('\n').filter(Boolean);
});

if (['probe', 'lighthouse', 'filter', 'balance'].some(want)) {
  const port = 4329;
  const server = await serve(port);
  const urlFor = (p) => `http://127.0.0.1:${port}${base().slice(0, -1)}${p}`;
  await gate('probe', () => probe(urlFor, SAMPLES.probe, path.join(OUT, 'shots')));
  await gate('filter', () => filterCheck(urlFor));
  await gate('balance', () => balanceCheck(urlFor));
  await gate('lighthouse', () => lighthouse(urlFor, SAMPLES.lighthouse, path.join(OUT, 'lighthouse')));
  server.close();
}

fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
console.log(failed ? `\n${failed} gate(s) failed` : '\nall gates passed');
process.exit(failed ? 1 : 0);
