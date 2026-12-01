// Q1: Lighthouse, all four categories, mobile and desktop, on the sample pages. Runs as a child
// process without blocking, because the test server lives in the gate runner's own event loop.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { chromePath } from './probe.mjs';
import { LIGHTHOUSE_MIN } from './config.mjs';

const CLI = path.resolve(import.meta.dirname, '..', 'node_modules', 'lighthouse', 'cli', 'index.js');
const CATS = ['performance', 'accessibility', 'best-practices', 'seo'];

function run(args) {
  return new Promise((resolve) => {
    const p = spawn(process.execPath, args, { env: { ...process.env, CHROME_PATH: chromePath() }, stdio: 'ignore' });
    const t = setTimeout(() => p.kill(), 180000);
    p.on('exit', () => { clearTimeout(t); resolve(); });
  });
}

async function once(url, preset, out) {
  fs.rmSync(out, { force: true });
  const args = [
    CLI, url, '--quiet', '--output=json', `--output-path=${out}`,
    `--only-categories=${CATS.join(',')}`,
    '--chrome-flags=--headless=new --no-sandbox --disable-gpu',
  ];
  if (preset === 'desktop') args.push('--preset=desktop');
  await run(args);
  if (!fs.existsSync(out)) return null;
  const r = JSON.parse(fs.readFileSync(out, 'utf8'));
  const scores = Object.fromEntries(CATS.map((c) => [c, r.categories?.[c]?.score ?? 0]));
  const failing = Object.values(r.audits || {})
    .filter((a) => a.score !== null && a.score < 1 && a.scoreDisplayMode === 'binary')
    .map((a) => a.id);
  const lcp = r.audits?.['largest-contentful-paint']?.numericValue ?? null;
  const cls = r.audits?.['cumulative-layout-shift']?.numericValue ?? null;
  const tbt = r.audits?.['total-blocking-time']?.numericValue ?? null;
  return { scores, failing, lcp, cls, tbt };
}

export async function lighthouse(urlFor, pages, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const errors = [];
  const results = [];
  for (const p of pages) {
    for (const preset of ['mobile', 'desktop']) {
      const slug = p.replace(/[^a-z0-9.-]+/gi, '_').replace(/^_|_$/g, '') || 'home';
      const out = path.join(outDir, `lh-${slug}-${preset}.json`);
      // performance varies run to run on shared machines: one retry before failing
      const q2Fails = (x) => p === '/' && (!(x.tbt < 50) || x.cls > 0 || (preset === 'desktop' && !(x.lcp < 1500)));
      let r = await once(urlFor(p), preset, out);
      if (!r || CATS.some((c) => r.scores[c] < LIGHTHOUSE_MIN) || q2Fails(r)) r = await once(urlFor(p), preset, out);
      if (!r) { errors.push(`${p} ${preset}: lighthouse did not run`); continue; }
      results.push({ page: p, preset, ...r.scores, lcp: r.lcp, cls: r.cls, tbt: r.tbt });
      if (p === '/' && !(r.tbt < 50)) errors.push(`/ ${preset}: TBT ${Math.round(r.tbt)} ms, budget 50 (Q2)`);
      // Q2 on the homepage: LCP under 1.5 s (desktop profile) and no layout shift
      if (p === '/' && preset === 'desktop' && !(r.lcp < 1500)) errors.push(`/ desktop: LCP ${Math.round(r.lcp)} ms, budget 1500 (Q2)`);
      if (p === '/' && r.cls > 0) errors.push(`/ ${preset}: CLS ${r.cls} (Q2)`);
      for (const c of CATS) {
        if (r.scores[c] < LIGHTHOUSE_MIN) errors.push(`${p} ${preset}: ${c} ${Math.round(r.scores[c] * 100)} < ${LIGHTHOUSE_MIN * 100} (failing: ${r.failing.join(', ')})`);
      }
    }
  }
  return { errors, results };
}
