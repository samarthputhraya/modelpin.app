// Writes the SHA-256 of every file the deploy ships, keyed by its site path, so a later check
// can prove the live site still serves exactly these bytes (scripts/integrity_watch.mjs).
// Run after every step that writes into dist/:  node scripts/manifest.mjs dist > manifest.json
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2] || 'dist');

function walk(dir) {
  const out = [];
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) out.push(...walk(p));
    else if (d.isFile()) out.push(p);
  }
  return out;
}

const files = {};
for (const f of walk(root).sort()) {
  const rel = path.relative(root, f).split(path.sep).join('/');
  files[rel] = crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
}
process.stdout.write(
  JSON.stringify(
    { generated: new Date().toISOString(), commit: process.env.GITHUB_SHA || null, count: Object.keys(files).length, files },
    null,
    1,
  ),
);
