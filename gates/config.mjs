// What the gates check, in one place. Spec section 11 (T10) and the quality bar Q1-Q21.

/** Pages the browser gates open: probe (Q5-Q13) and Lighthouse (Q1). Site paths, no base. */
export const SAMPLES = {
  probe: [
    '/',
    '/paid-check/',
    '/canary/',
    '/accessibility/',
    '/404.html',
    '/registry/',
    '/registry/anthropic/',
    '/registry/openai/gpt-4o-2024-08-06/', // deprecated, dated, replacement, alias
    '/registry/google/gemini-4-hydrogen/', // active, no date, long note
    '/registry/anthropic/claude-opus-4-1-20250805/', // retired
  ],
  lighthouse: [
    '/',
    '/registry/',
    '/registry/openai/',
    '/registry/openai/gpt-4o-2024-08-06/',
    '/registry/google/gemini-4-hydrogen/',
    '/registry/openai/gpt-4o/', // an alias page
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
  noScript: [/^\/registry\/[^/]+\/[^/]+\/$/],
};

/** Q21: words and lines the site never prints (V1, G3, C4, owner rules). Case-insensitive. */
export const BANNED = [
  /revolutionary/i, /seamless/i, /\bleverag/i, /\bempower/i, /cutting-edge/i, /ai-powered/i, /next-gen/i,
  /supercharge/i, /effortless/i, /trusted by/i, /guarantee/i, /catches every/i,
  /dependabot for ai models/i, /opens? (a )?pull requests?/i, /red build means/i,
  /30 seconds/i, /atlassian/i, /codegeist/i, /co-authored-by/i, /generated with/i,
  /\bSamarth\b(?!a)/, // the owner's name is spelled Samartha (decision P-name)
];

/** Q1: Lighthouse floor for each of the four categories. */
export const LIGHTHOUSE_MIN = 0.95;
