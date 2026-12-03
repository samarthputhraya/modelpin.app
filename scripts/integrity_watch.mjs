// Integrity watch (security assessment 2026-12, MP-428). Read-only, public data only.
//   node scripts/integrity_watch.mjs <manifest.json> [--prove]
// Fails (exit 1, every problem listed) when:
//   - a file the last deploy shipped is served with different bytes, or is missing;
//   - a DNS record set differs from integrity/expected.json;
//   - the TLS certificate is not from the expected CA or expires soon;
//   - a PyPI file of the engine has no provenance, or provenance from another publisher;
//   - the Action's floating `v1` tag does not point at the newest release tag.
// --prove adds one deliberately wrong expectation, to show the watch can fail (run by hand).
import crypto from 'node:crypto';
import fs from 'node:fs';
import tls from 'node:tls';

const expected = JSON.parse(fs.readFileSync(new URL('../integrity/expected.json', import.meta.url), 'utf8'));
const manifestPath = process.argv[2];
const prove = process.argv.includes('--prove');
const problems = [];
const notes = [];
const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';

async function get(url, opts = {}) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url, { redirect: 'follow', ...opts });
      if (r.status >= 500 && attempt < 3) continue;
      return r;
    } catch (e) {
      if (attempt === 3) throw e;
    }
  }
}

// ---- 1. the live site serves exactly what the last deploy shipped
async function checkSite() {
  if (!manifestPath || !fs.existsSync(manifestPath)) {
    problems.push(`site: no deploy manifest at ${manifestPath} (the last deploy did not publish one)`);
    return;
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = Object.entries(manifest.files);
  let checked = 0;
  const bad = [];
  const queue = [...entries];
  async function worker() {
    while (queue.length) {
      const [rel, hash] = queue.shift();
      const url = `${expected.site}/${rel}`;
      try {
        const r = await get(url, { headers: { 'cache-control': 'no-cache' } });
        if (r.status !== 200) {
          bad.push(`${rel}: HTTP ${r.status}`);
          continue;
        }
        const body = Buffer.from(await r.arrayBuffer());
        const got = crypto.createHash('sha256').update(body).digest('hex');
        if (got !== hash) bad.push(`${rel}: served bytes differ from the deploy`);
        else checked++;
      } catch (e) {
        bad.push(`${rel}: ${e.message}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 8 }, worker));
  notes.push(`site: ${checked}/${entries.length} files match the deploy of ${manifest.generated} (${manifest.commit || 'unknown commit'})`);
  if (bad.length) problems.push(`site: ${bad.length} file(s) differ:\n    ${bad.slice(0, 20).join('\n    ')}`);
}

// ---- 2. DNS, through two public resolvers
async function doh(name, type) {
  const answers = new Set();
  for (const base of ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve']) {
    const r = await get(`${base}?name=${encodeURIComponent(name)}&type=${type}`, {
      headers: { accept: 'application/dns-json' },
    });
    const d = await r.json();
    const set = (d.Answer || [])
      .filter((a) => a.type === { A: 1, NS: 2, CNAME: 5, MX: 15, TXT: 16, AAAA: 28, CAA: 257 }[type])
      .map((a) => String(a.data).trim())
      // TXT: one resolver quotes each string and splits long ones ("a" "b"), the other does not
      .map((v) => (type === 'TXT' ? v.replace(/"\s+"/g, '').replace(/^"|"$/g, '') : v))
      .sort();
    answers.add(JSON.stringify(set));
  }
  return [...answers].map((s) => JSON.parse(s));
}

async function checkDns() {
  const want = { ...expected.dns };
  if (prove) want['modelpin.app A'] = [['192.0.2.1']];
  for (const [key, allowed] of Object.entries(want)) {
    const [name, type] = key.split(' ');
    const seen = await doh(name, type);
    for (const got of seen) {
      const ok = allowed.some((set) => JSON.stringify([...set].sort()) === JSON.stringify(got));
      if (!ok) problems.push(`dns: ${key} is ${JSON.stringify(got)}; expected one of ${JSON.stringify(allowed)}`);
    }
    if (seen.length > 1) notes.push(`dns: ${key}: the two resolvers disagree ${JSON.stringify(seen)}`);
  }
  for (const [name, needles] of Object.entries(expected.txt_must_include)) {
    const [txt] = await doh(name, 'TXT');
    for (const needle of needles) {
      if (!txt.some((t) => t.includes(needle))) problems.push(`dns: ${name} TXT lacks "${needle}"`);
    }
  }
}

// ---- 3. TLS certificate
function checkTls() {
  return new Promise((resolve) => {
    const { host, issuer_org, min_days_left } = expected.tls;
    const s = tls.connect({ host, port: 443, servername: host }, () => {
      const c = s.getPeerCertificate();
      const days = Math.floor((new Date(c.valid_to) - Date.now()) / 86400000);
      if (!String(c.issuer?.O || '').includes(issuer_org)) problems.push(`tls: issuer is "${c.issuer?.O}", expected ${issuer_org}`);
      if (days < min_days_left) problems.push(`tls: certificate expires in ${days} days`);
      notes.push(`tls: ${c.issuer?.O} ${c.issuer?.CN}, ${days} days left`);
      s.end();
      resolve();
    });
    s.on('error', (e) => {
      problems.push(`tls: ${e.message}`);
      resolve();
    });
  });
}

// ---- 4. every PyPI file of the engine carries provenance from this repository's release workflow
async function checkPypi() {
  const p = expected.pypi;
  const r = await get(`https://pypi.org/simple/${p.project}/`, { headers: { accept: 'application/vnd.pypi.simple.v1+json' } });
  const files = (await r.json()).files || [];
  let verified = 0;
  for (const f of files) {
    if (p.no_provenance_allowed.includes(f.filename)) continue;
    const version = f.filename.slice(p.project.length + 1).replace(/\.tar\.gz$/, '').split('-')[0];
    const pr = await get(`https://pypi.org/integrity/${p.project}/${version}/${f.filename}/provenance`, {
      headers: { accept: 'application/json' },
    });
    if (pr.status !== 200) {
      problems.push(`pypi: ${f.filename} has no provenance (HTTP ${pr.status}); it was not published by release.yml`);
      continue;
    }
    const pubs = ((await pr.json()).attestation_bundles || []).map((b) => b.publisher || {});
    const good = pubs.some(
      (x) =>
        x.kind === 'GitHub' &&
        String(x.repository).toLowerCase() === p.publisher_repository &&
        x.workflow === p.workflow &&
        x.environment === p.environment,
    );
    if (!good) problems.push(`pypi: ${f.filename} provenance names ${JSON.stringify(pubs)}`);
    else verified++;
  }
  notes.push(`pypi: ${verified} file(s) verified against ${p.publisher_repository} ${p.workflow} env ${p.environment}`);
}

// ---- 5. `v1` points at the newest release tag
async function checkV1() {
  const headers = { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) };
  const api = `https://api.github.com/repos/${expected.engine_repo}`;
  const refs = await (await get(`${api}/git/matching-refs/tags/v`, { headers })).json();
  const commitOf = async (ref) => {
    let { sha, type } = ref.object;
    while (type === 'tag') ({ sha, type } = (await (await get(`${api}/git/tags/${sha}`, { headers })).json()).object);
    return sha;
  };
  const releases = refs
    .map((r) => ({ r, m: r.ref.match(/^refs\/tags\/v(\d+)\.(\d+)\.(\d+)$/) }))
    .filter((x) => x.m)
    .sort((a, b) => a.m.slice(1).map(Number).reduce((acc, n, i) => acc || n - b.m.slice(1).map(Number)[i], 0));
  const newest = releases.at(-1);
  const v1 = refs.find((r) => r.ref === 'refs/tags/v1');
  if (!newest || !v1) {
    problems.push('v1: could not read the release tags or v1');
    return;
  }
  const [a, b] = [await commitOf(v1), await commitOf(newest.r)];
  if (a !== b) problems.push(`v1: points at ${a.slice(0, 10)}, the newest release ${newest.r.ref.slice(10)} at ${b.slice(0, 10)}`);
  else notes.push(`v1: matches ${newest.r.ref.slice(10)} (${b.slice(0, 10)})`);
}

// ---- 6. the MTA-STS policy is served exactly as published (ADR-0059 phase A). RFC 8461: the
// policy is fetched over HTTPS, redirects must not be followed, and it is text/plain. A policy
// change must also change the id in the _mta-sts TXT record, which section 2 checks.
async function checkMtaSts() {
  const want = expected.mta_sts;
  if (!want) return;
  try {
    const r = await get(want.url, { redirect: 'manual' });
    const type = r.headers.get('content-type') || '';
    const body = (await r.text()).replace(/\r\n/g, '\n').trim();
    if (r.status !== 200) problems.push(`mta-sts: ${want.url} answered HTTP ${r.status}`);
    else if (!type.startsWith('text/plain')) problems.push(`mta-sts: content-type is "${type}", not text/plain`);
    else if (body !== want.policy.join('\n')) problems.push('mta-sts: the served policy differs from integrity/expected.json');
    else notes.push(`mta-sts: policy served as published (${want.policy.find((l) => l.startsWith('mode:'))})`);
  } catch (e) {
    problems.push(`mta-sts: ${e.message}`);
  }
}

await Promise.all([checkSite(), checkDns(), checkTls(), checkPypi(), checkV1(), checkMtaSts()]);
for (const n of notes) console.log(`ok    ${n}`);
if (problems.length) {
  for (const p of problems) console.log(`FAIL  ${p}`);
  console.log(`\nintegrity watch: ${problems.length} problem(s). See ops incident runbook if any is unexpected.`);
  process.exit(1);
}
console.log('\nintegrity watch: all checks passed');
