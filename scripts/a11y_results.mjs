// After the gates pass: write their accessibility results into /accessibility/ (copy C38), so the
// deployed page shows the checks that let this very build through.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const page = path.join(ROOT, 'dist', 'accessibility', 'index.html');
const report = JSON.parse(fs.readFileSync(path.join(ROOT, 'gates', 'out', 'report.json'), 'utf8'));
const { A11Y_CHECKS, A11Y_COLS, A11Y_RESULT } = await import('../src/lib/copy.ts');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const rows = Object.entries(A11Y_CHECKS).map(([name, what]) => {
  const g = report.gates[name];
  if (!g) throw new Error(`gate ${name} did not run; the accessibility page cannot report it`);
  if (!g.ok) throw new Error(`gate ${name} failed; nothing is published`);
  return `<tr><th scope="row">${esc(name)}</th><td>${esc(what)}</td><td>${esc(A11Y_RESULT(0, report.at))}</td></tr>`;
});
const table = `<table><thead><tr>${A11Y_COLS.map((c) => `<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
const html = fs.readFileSync(page, 'utf8');
if (!html.includes('<!--gate-results-->')) throw new Error('the accessibility page has no results slot');
fs.writeFileSync(page, html.replace('<!--gate-results-->', table));
console.log(`accessibility: wrote ${rows.length} gate results`);
