// What the gates check, in one place. Spec section 11 (T10) and the quality bar Q1-Q21.

import fs from 'node:fs';

/** The shutdown date with the most ids, read from the build's data: a vendor can move a date. */
const { days } = JSON.parse(fs.readFileSync(new URL('../src/data/generated/registry.json', import.meta.url), 'utf8'));
const DAY = [...days].sort((a, b) => b.ids.length - a.ids.length).slice(0, 1).map((d) => `/shutdowns/${d.date}/`);

/** Pages the browser gates open: probe (Q5-Q13) and Lighthouse (Q1). Site paths, no base. */
export const SAMPLES = {
  probe: [
    '/',
    '/docs/',
    '/reports/modelpin-drift-map-1/',
    '/reports/modelpin-shutdown-census-1/', // five tables, long file paths
    '/paid-check/',
    '/canary/',
    '/accessibility/',
    '/404.html',
    '/registry/',
    '/registry/anthropic/',
    '/registry/openai/gpt-4o-2024-08-06/', // deprecated, dated, replacement, alias
    '/registry/google/gemini-4-hydrogen/', // active, no date, long note
    '/registry/anthropic/claude-opus-4-1-20250805/', // retired
    '/shutdowns/',
    ...DAY,
  ],
  lighthouse: [
    '/',
    '/registry/',
    '/registry/openai/',
    '/registry/openai/gpt-4o-2024-08-06/',
    '/registry/google/gemini-4-hydrogen/',
    '/registry/openai/gpt-4o/', // an alias page
    '/docs/',
    ...DAY,
  ],
};

/**
 * Site paths that a later build slice creates. A link to one of these is allowed while it is
 * listed here; the launch slice requires this list to be empty.
 */
export const PENDING = [];

/** Q3 budgets, compressed bytes. */
export const BUDGET = {
  homeScripts: 160 * 1024,
  otherScripts: 20 * 1024,
  homePage: 500 * 1024,
  fonts: 2,
  /** pages that must ship no script at all */
  noScript: [/^\/registry\/[^/]+\/[^/]+\/$/, /^\/shutdowns\//],
};

/**
 * Q21, policy lines: never printed anywhere, the release's rendered documents included (G3, C4,
 * the owner's rules). "does not open pull requests" is the policy itself, so a negation passes.
 */
export const BANNED_POLICY = [
  /dependabot for ai models/i, /(?<!\bnot )(?<!\bnever )\bopens? (a )?pull requests?/i, /red build means/i,
  /30 seconds/i, /atlassian/i, /codegeist/i, /co-authored-by/i, /generated with/i,
  /\bSamarth\b(?!a)/, // the owner's name is spelled Samartha (decision P-name)
];
/** Q21, voice: marketing words the site's own copy never uses (V1). Not applied to the release's documents. */
export const BANNED = [
  ...BANNED_POLICY,
  /revolutionary/i, /seamless/i, /\bleverag/i, /\bempower/i, /cutting-edge/i, /ai-powered/i, /next-gen/i,
  /supercharge/i, /effortless/i, /trusted by/i, /guarantee/i, /catches every/i,
];
/** Paths that are the release's own documents rendered verbatim (slice 5). */
export const RENDERED = [/^\/docs[/.]/, /^\/method[/.]/, /^\/reports\/[^/]+[/.]/, /^\/changelog[/.]/, /^\/llms\.txt$/];

/** Q1: Lighthouse floor for each of the four categories. */
export const LIGHTHOUSE_MIN = 0.95;
