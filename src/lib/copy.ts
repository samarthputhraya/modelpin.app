// Every public sentence on the site lives here, keyed to its row in the private claims review
// (C1-C38, reviewed 2026-12-01) or to the design spec section it comes from. Templates contain no
// typed numbers: the gates/digits check fails the build on a digit in an .astro template, and the
// values that fill these lines come from the engine's release data. Changing a line here needs the
// owner's approval and a claims review.
import { countWord, fmtDate, fmtDateLong } from './fmt.ts';

export const BRAND = 'Modelpin';

// ---- Home (C1-C17) ----
export const C1_TITLE = 'Modelpin: model-migration checks for teams shipping LLM apps';
export const C2_HEADLINE = 'Pin the behavior, not the model.';
export const C3_SENTENCE =
  "For teams shipping LLM apps: before you switch models, replay your app's real requests on the new one and see what actually changed.";
export const SHORT_LINE = 'Model-migration checks for teams shipping LLM apps.'; // spec 2, B1
export const C4_TRY = 'Try the offline demo';
export const C4_RETIRE = 'When does my model retire?';
export const C5_EXAMPLE = (scenarioWord: string, version: string) =>
  `Example, not a real run: five invented scenarios for a shop's support assistant, drawn the way the offline demo shows them (recorded answers, 5 per scenario per side). The shipped demo has ${scenarioWord} different scenarios until the next release; the output further down is the real ${version} output.`;
export const C6_DEMO =
  'The offline demo: recorded answers, 5 runs of each scenario on each of two demo models. No API is called.';
export const C7_LEFT = ["today's model", '5 runs'];
export const C7_RIGHT = ['the new model', '5 runs'];
export const C8 = [
  {
    k: 'greeting',
    name: 'Greeting',
    v: 'SAME',
    c: 'same',
    ds: 'A customer says hello. Both models greet them the same way on all 5 runs, so the beam stays level.',
  },
  {
    k: 'checkout',
    name: 'Checkout',
    v: 'REGRESSION',
    c: 'reg',
    ds: 'A customer pays for an order. Today\'s model charges the card once. The new model charges it twice, on all 5 runs.',
  },
  {
    k: 'cancel_plan',
    name: 'Cancel plan',
    v: 'REGRESSION',
    c: 'reg',
    ds: "A customer asks to cancel. Today's model cancels the plan. The new model refuses to, on all 5 runs.",
  },
  {
    k: 'price_question',
    name: 'Price question',
    v: 'MINOR',
    c: 'min',
    ds: '"$29 a month" became "29 a month". The app\'s check for the $ sign fails: a small change that does not fail the build.',
  },
  {
    k: 'product_description',
    name: 'Product description',
    v: 'SAME',
    c: 'same',
    ds: 'The wording differs on every run, on both models. No tool call, refusal or text check changed, so Modelpin stays quiet. Offline, the meaning check is off; with a judge key it also compares what the answers say.',
  },
] as const;
export const C9_TRY_TITLE = 'Try it offline. No API key, no cost.';
export const C10_TRY_TEXT = (scenarioWord: string) =>
  `${scenarioWord} scenarios, five runs on each model, and a verdict for each. It exits 1, the way a CI build fails.`;
export const C11_COPY = 'Copy the demo';
export const C11_FINE =
  'Python 3.11 or newer. Apache-2.0. On our test machine the install took about 40 s and the demo 3 to 4 s (Windows 11, Python 3.12, 30 Nov 2026).';
export const C12_HEAD = 'Retiring next.';
// C12 narrowed 2026-12-01 by the final claims review: every source_url in the registry is a vendor
// web page; no entry was read from an API.
export const C12_REST = "Dates from the vendors' own pages, each with the day it was read.";

/** Whose page a Google date is from (scripts/export.py, from the first date page on). Google dates its two
 * services apart, so a line about such a date names the service and never says "shuts down" (MP-505). */
export type DateOn = { name: string; earliest: boolean } | null;
const service = (on: { name: string }) => (on.name === 'Gemini API' ? `the ${on.name}` : on.name);

/** C13: the countdown on a shelf card and a model page. */
export function c13When(days: number, on: DateOn = null): string {
  if (days < 0) return 'Date passed'; // never "Shut down": see modelAnswer
  const when = days > 1 ? `in ${days} days` : days === 1 ? 'tomorrow' : 'today';
  return on ? `${on.earliest ? 'Earliest' : on.name} shutdown ${when}` : `Shuts down ${when}`;
}
export const C13_VENDOR_DATE = (vendor: string, iso: string) => `${vendor}, ${fmtDate(iso)}`;
/** `on` is the service whose page names the replacement, where that is not the page the date is from. */
export const C13_REPLACEMENT = (id: string, on: string | null = null) => `Replacement${on ? ` on the ${on}` : ''}: ${id}`;
export const C13_NO_REPLACEMENT = 'No replacement named';
/** `dateOnly`: the replacement beside it was read from another page, so only the date is from this one. */
export const C13_READ = (iso: string, host: string, dateOnly = false) => `${dateOnly ? 'Date read' : 'Read'} ${fmtDate(iso)} from ${host}`;
export const OTHER_REPLACEMENT = (id: string) => `Vertex AI names ${id}.`;
export const SHELF_EMPTY = 'No shutdown dates are announced in the registry right now.'; // spec 7.1
export const C14_PROOF = 'The proof is text you can copy.';
export const C15_PROOF = (version: string, date: string) =>
  `No dashboard mock-up. This is what the last demo command prints, captured from modelpin ${version} on ${date}.`;
export const C15_BUTTON = 'Read how a check decides';
export const C16_HEAD = 'Open source.';
export const C16_REST =
  'Your key goes only to your model provider. The tool has no Modelpin server and sends no telemetry.';
export const C16_NOTE = 'This website counts visits: see Privacy.';
// C17 facts as [lead, rest]: the lead is set large, the two read as the reviewed sentence.
export const C17_LICENCE = ['Apache-2.0:', 'CLI, engine, registry, Reports and the GitHub Action'];
export const C17_COUNT = (n: number) => [
  String(n),
  'chat and text model ids with retirement dates, read from OpenAI, Anthropic and Google pages',
];
// chat and text only, as the list on the same page; since 0.5.10 the registry has earlier audio dates too
export const C17_NEXT = (iso: string, id: string, on: DateOn = null) => [
  'Next chat or text model shutdown in the registry:',
  `${fmtDate(iso)}${on?.earliest ? ' at the earliest' : ''}, ${id}${on ? ` on ${service(on)}` : ''}`,
];
export const C17_ACCOUNT = ['No Modelpin account to create.', 'pip install and run.'];

/** E3 announcement bar: generated, shown only in the 14 days before a date with 3+ shutdowns. */
export const BANNER = (n: number, iso: string) => `The registry has ${n} entries with the shutdown date ${fmtDate(iso)}.`;
export const BANNER_LINK = 'See which in the registry';

// ---- Footer (C18-C20) ----
export const C18_TAGLINE = 'Pin the behavior, not the model.';
export const C19_LEGAL =
  'Copyright 2026 Samartha Puthraya. The Modelpin code is Apache-2.0. Modelpin™ is an unregistered trademark of Samartha Puthraya.';
export const C20_BUILT = (version: string, stamp: string) => `Built from modelpin ${version} on ${stamp}.`;

// ---- Paid migration check (C21-C27) ----
export const C21 = 'Paid migration check';
export const C22 =
  'OpenAI shuts down gpt-4o-2024-08-06, gpt-4o-2024-11-20, gpt-4o-mini-2024-07-18, gpt-4.1-2025-04-14 and gpt-4.1-mini-2025-04-14 on 14 Jan 2027. The replacement it names for all five is gpt-6-luna.';
/** The registry facts C22 states; a build test fails if the registry stops matching them. */
export const C22_FACTS = {
  date: '2027-01-14',
  replacement: 'gpt-6-luna',
  ids: ['gpt-4o-2024-08-06', 'gpt-4o-2024-11-20', 'gpt-4o-mini-2024-07-18', 'gpt-4.1-2025-04-14', 'gpt-4.1-mini-2025-04-14'],
};
export const C23 =
  "You pick 8 to 15 of your app's real requests. Modelpin runs each one several times on your current model and on the replacement, on your machine with your own API key. Requests that use tools run on gpt-6-luna with reasoning off, the only setting OpenAI's Chat Completions API accepts tools with. You send me the report files it writes (your prompts and the models' answers; Modelpin never writes your key into them, but check that none is pasted inside a prompt before you send), and I send you which requests behave differently, with the counts, and what the check did not cover.";
export const C24 = "If your prompts can't leave your machine, we run it together on a screen share instead.";
export const C25 =
  "This is a paid check. Once I know how many requests you'd pick and whether they use tools, I quote a fixed price, and you decide then.";
export const C26 = 'I reply within 2 working days.';
export const C26_BUTTON = 'Email contact@modelpin.app';
export const C27 =
  'I use report files only to write your result, keep them out of every code repository, and delete them, including the email copy, when I send it, unless you ask me to keep them.';

// ---- About (C28-C30) ----
export const C28 = 'Modelpin is built and maintained by Samartha Puthraya.';
export const C29 =
  'Open-core. The CLI, Action, engine, registry and Reports are Apache-2.0 and stay open. There is no hosted product today.';
export const C30 =
  'Ran Modelpin on your app? Tell me what it found: post in GitHub Discussions, or email contact@modelpin.app. I reply within 2 working days.';

// ---- Legal, privacy, security, accessibility (C31-C38) ----
export const C31 =
  'Modelpin™ and the modelpin wordmark (the word in rounded letters, its i drawn as a pin) are unregistered trademarks of Samartha Puthraya.';
export const C32 =
  'Modelpin is not affiliated with OpenAI, Anthropic or Google. Their names are used only to identify their models.';
export const C33 =
  'Retirement dates are the vendors\' own, for their own APIs, transcribed from the page named beside each date on the day shown. Azure OpenAI, Amazon Bedrock and sometimes Vertex AI set their own dates. Vendors change dates; check their page before you act on one. Modelpin does not poll vendors: the registry is as current as the release it ships in, and a model it does not list is reported as unknown, never as clear.';
export const C33_SHORT = 'Vendors change dates; check their page before you act on one.';
export const C34 = 'This site sets no cookies and stores nothing in your browser.';
export const C35 =
  'Visits are counted with GoatCounter. It sets no cookies and does not store IP addresses; it holds your IP address and browser string in memory for up to 8 hours to tell visits apart, then discards them. This is the one third-party request this site makes. Source: goatcounter.com/help/privacy, read 30 Nov 2026.';
export const C35_SENT = // NEW (security assessment 2026-12, P-01): what one count sends and what GoatCounter keeps
  'Each count sends GoatCounter the page\'s path and title and, if a link on another site brought you here, that site\'s address without its path (for example https://news.ycombinator.com). It sends no query string, and no screen size or other device details. From the request itself, GoatCounter records your browser, operating system, language and country. It keeps these, the page and the referring site as counts per day or hour. Source: goatcounter.com/help/privacy, read 3 Dec 2026.';
export const C35_BASIS = // NEW (P-01): the GDPR basics
  'I, Samartha Puthraya, run this site and am responsible for the data it collects. I count visits to see which pages are read and which sites send readers; the legal basis is legitimate interest under the GDPR, Article 6(1)(f). GoatCounter (counting) and GitHub (hosting) receive the data described above. You can object to the counting under Article 21, or ask what is held about you, at contact@modelpin.app; the counts are not tied to a person, so there may be nothing to find. You can also complain to your data protection authority.';
export const C36 = "GitHub Pages, which hosts this site, logs visitors' IP addresses for security purposes.";
export const C37 =
  'Report a vulnerability privately through GitHub\'s private vulnerability reporting. I aim to acknowledge a report within 72 hours.';
// NEW (2026-12-03): how a release reaches PyPI. Every line except the Trusted Publishing one can be checked on
// GitHub and PyPI; that line's "no PyPI API token" is the owner's account check of 2026-12-03. 0.1.0 and 0.1.1
// have no attestation, hence "since 0.1.2". The hash-checked line holds from 0.5.8 (on PyPI 2026-12-05): its
// attestation names e88a307, whose release.yml build job installs its Python packages with --require-hashes.
// It names the build job only: the smoke and verify jobs install pip and the wheel without hashes.
export const C39_HEAD = 'How a release is made';
export const C39_ITEMS = [
  'Every release since 0.1.2 was built by GitHub Actions from a tagged commit. The build refuses a commit that is not on main or has not passed the required checks.',
  'Since 0.5.8, the job that builds a release\'s files installs only exact versions of its Python packages, each checked by its hash.',
  'Since 0.1.2, each upload has gone through PyPI Trusted Publishing, which uses a token that expires within 15 minutes. The project keeps no PyPI API token.',
  'Each file of every release since 0.1.2 carries a signed attestation (PEP 740) naming the workflow and commit that built it.',
  'Since 23 November 2026, a release tag such as v0.5.7 cannot be moved or deleted. The Action\'s v1 tag moves to each new release on purpose.',
];
export const C39_BADGE = 'OpenSSF Best Practices: passing';
export const C38 =
  'This site aims to meet WCAG 2.2 AA. Every build is checked for contrast, keyboard focus, labels and page weight; the latest results are below.';

// ---- Registry (spec 7.3, S1, S6) ----
export const REGISTRY_HEAD = 'Model retirement dates.';
export const VENDOR_HEAD = (vendor: string) => `${vendor} model retirement dates.`;
export const REGISTRY_TITLE = 'Model retirement dates for OpenAI, Anthropic and Google | Modelpin';
export const REGISTRY_DESC = (n: number) =>
  `${n} model ids from OpenAI, Anthropic and Google, with the shutdown date where one is announced, each read from the vendor's own page on the day shown.`;
export const VENDOR_DESC = (vendor: string, n: number) =>
  `${n} ${vendor} model ids, with the shutdown date where one is announced, each read from ${vendor}'s own page on the day shown.`;
export const VENDOR_SOURCES = 'Pages these dates were read from';
export const FEED_TITLE = 'Modelpin: model shutdown dates';
export const REGISTRY_FRESH = (version: string, oldest: string, newest: string) =>
  `From modelpin ${version}, entries read ${fmtDate(oldest)} to ${fmtDate(newest)}. Modelpin does not poll vendors.`;
export const REGISTRY_EMPTY = (n: number) =>
  `No model matches. The registry has ${n} entries; an id it does not know is not cleared.`;

/** S6: sentence one of a model page answers the search in words. Once the date has passed it gives the
 * date only (MP-502): a vendor can keep an id answering from another model, as Google does for
 * gemini-2.5-flash, and the registry holds that in its note, not in a field. A Google date is one
 * service's, so the sentence names it, before and after the day (MP-505). */
export function modelAnswer(id: string, retiredAt: string | null, days: number | null, on: DateOn = null): string {
  if (!retiredAt || days === null) return `${id} has no announced shutdown date.`;
  const date = fmtDate(retiredAt);
  if (on) return `The ${on.earliest ? 'earliest ' : ''}shutdown date of ${id} on ${service(on)} ${days < 0 ? 'was' : 'is'} ${date}.`;
  return days < 0 ? `The shutdown date of ${id} was ${date}.` : `${id} shuts down on ${date}.`;
}
export const modelTitle = (id: string, retiredAt: string | null, on: DateOn = null) =>
  `${id} ${on?.earliest ? 'earliest ' : ''}retirement date${on && !on.earliest ? ` on ${service(on)}` : ''}: ${retiredAt ? fmtDate(retiredAt) : 'none announced'} | Modelpin`;
/** The label before the date in a model page's social image. */
export const SHUTDOWN_LABEL = (on: DateOn) => (on ? `${on.earliest ? 'Earliest' : on.name} shutdown` : L.shutdown);
export const vendorTitle = (vendor: string) => `${vendor} model retirement dates | Modelpin`;
export const CHECK_ON = (id: string) => `Check your app on ${id}`;

// ---- Shutdown dates, one page per date (MP-472). NEW lines: the owner approves them before the
// deploy. A page can be read after its day, so each line says what the registry holds, never that an id
// is gone, never that the list is all a vendor has, and never how a replacement behaves. ----
const TITLE_MAX = 90; // the long-title limit of the html-validate gate
const word = (n: number) => countWord(n).toLowerCase();
const and = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`);
const count = (n: number, one: string, many = `${one}s`) => `${word(n)} ${n === 1 ? one : many}`;

/** A day's ids by the page their date was read from. Google calls the dates on its Gemini API page "the
 * earliest possible dates on which a model might be retired", so those groups say "earliest". */
type DayGroup = { name: string; ids: string[]; earliest: boolean };
const split = (groups: DayGroup[]) => [groups.filter((g) => !g.earliest), groups.filter((g) => g.earliest)];

/** "The Modelpin registry has nine OpenAI model ids listed for shutdown on 14 January 2027." */
export const DAY_HEAD = (groups: DayGroup[], iso: string) => {
  const day = fmtDateLong(iso);
  const [set, earliest] = split(groups);
  const held = (list: DayGroup[]) => and(list.map((g) => count(g.ids.length, `${g.name} model id`)));
  const parts = [
    ...(set.length ? [`${held(set)} listed for shutdown on ${day}`] : []),
    ...(earliest.length
      ? [`${held(earliest)} with ${set.length ? 'that day' : day} as ${earliest.flatMap((g) => g.ids).length > 1 ? 'their' : 'its'} earliest shutdown date`]
      : []),
  ];
  return `The Modelpin registry has ${and(parts)}.`;
};
/** The day, who set it and as many of the ids (short names first, three at most) as a title holds. */
export const dayTitle = (groups: DayGroup[], iso: string, ids: string[]): string => {
  const [set, earliest] = split(groups);
  const names = (list: DayGroup[]) => and(list.map((g) => g.name));
  const kinds = [
    ...(set.length ? [`${names(set)} shutdown date`] : []),
    ...(earliest.length ? [`${names(earliest)} earliest shutdown date`] : []),
  ];
  const lead = `${and(kinds)} ${fmtDateLong(iso)}`;
  const titles = [3, 2, 1].filter((n) => n <= ids.length).map((n) => {
    const more = ids.length - n;
    return `${lead}: ${ids.slice(0, n).join(', ')}${more ? ` and ${more} more` : ''} | Modelpin`;
  });
  return titles.find((t) => t.length <= TITLE_MAX) ?? `${lead} | Modelpin`;
};
export const DAY_REPLACEMENT = (named: string[], missing: number) => {
  if (!named.length) return 'No replacement in the registry; see the note.';
  // two or more beside a list of ids would read as pairs, in an order that is not the registry's
  if (missing || named.length > 1) return 'Replacements are in the table.';
  return `Replacement in the registry: ${named[0]}.`;
};
export const DAY_IDS = (ids: string[]) => `The id${ids.length > 1 ? 's' : ''}: ${ids.join(', ')}.`;
export const DAY_HELD = (entries: number, aliases: number) =>
  aliases ? `The registry holds them as ${count(entries, 'entry', 'entries')} and ${count(aliases, 'alias', 'aliases')}.` : '';
/** How far off the day is, counted from the build and saying so, so a page read later is still right. */
export const DAY_WHEN = (days: number, built: string) => {
  if (days < 0) return "That day has passed. The date alone does not show whether an id still answers; the registry note has what the vendor's page said when it was read.";
  if (days === 0) return `This page was built on ${fmtDate(built)}, the day itself.`;
  return `This page was built on ${fmtDate(built)}, ${days} day${days > 1 ? 's' : ''} before that date.`;
};
export const DAY_FRESH = (version: string, oldest: string, newest: string) =>
  `From modelpin ${version}, entries read ${oldest === newest ? '' : `${fmtDate(oldest)} to `}${fmtDate(newest)}. Modelpin does not poll vendors.`;
export const DAY_LISTED = (name: string) => `${name} ids in the registry`;
export const DAY_NO_REPLACEMENT = 'None in the registry; see the note';
export const DAY_PLATFORMS = 'Azure OpenAI, Amazon Bedrock and sometimes Vertex AI set their own dates.'; // the C33 sentence
/** Also on the page of every Google model that has a date. */
export const GOOGLE_TWO_DATES =
  "The Gemini API and Vertex AI (Agent Platform on Google's cloud page) set dates separately: an id listed on one can stay available, or be re-routed to another model, on the other.";
export const DAY_GOOGLE = `${GOOGLE_TWO_DATES} The date is from the page under Read from. Where the replacement comes from the other page, the note says so.`;
export const DAY_CHECK = 'Check your own app';
export const DAY_CHECK_WHAT =
  "Run both in your app's folder. The second reads the model ids in your source, and in modelpin.yaml if you have one. For each id the registry knows, it shows any shutdown date and replacement; any other id is shown as unknown, never as clear. It needs no API key and calls no model.";
export const DAY_CHECK_LIMIT = (missed: string[]) =>
  `The scan does not find every id: ${missed.length ? `it does not recognise ${and(missed)} in source, and it does not open .env or .env.local` : 'it does not open .env or .env.local, for example'}. If it finds no id, it stops with "no models declared". Cloud and router spellings vary: openai/gpt-4o comes back unknown, while azure/gpt-4o is read as gpt-4o and shown with OpenAI's date. List the vendor's own id under models: in modelpin.yaml, and the same command checks it.`;
export const DAY_CLI = 'modelpin watch in the CLI reference';
export const DAY_NOTES = 'Registry notes';
export const DAY_NOTES_WHAT =
  'Each note is printed as the release has it. Where a vendor names more than one replacement, the table has one of them and the note has the rest.';
export const DAY_REPORTS = 'Reports that name this date';
export const DAYS_HEAD = 'Model shutdown dates.';
export const DAYS_REST = "Dates the vendors publish; each date's page gives the source and the day it was read.";
export const DAYS_TITLE = (names: string[]) => `Model shutdown dates by day${names.length ? `: ${and(names)}` : ''} | Modelpin`;
export const DAYS_DESC = (days: number, ids: number, names: string[], built: string) =>
  `As of ${fmtDate(built)}: ${count(days, 'shutdown date')} in the registry ${days === 1 ? 'has' : 'have'} not passed, with ${count(ids, 'model id')} from ${and(names)}. Each date has its own page, with its source and how to check your own app.`;
export const DAYS_PAST = 'Dates that have passed';

// ---- Slice 6 pages. NEW lines (not in the reviewed copy file) are marked NEW: the owner approves
// them on the preview before launch; the canary text is the published canary page's, verbatim. ----
export const T = {
  about: 'About | Modelpin',
  paid: 'Paid migration check | Modelpin',
  security: 'Security | Modelpin',
  privacy: 'Privacy | Modelpin',
  legal: 'Legal | Modelpin',
  a11y: 'Accessibility | Modelpin',
  canary: 'Daily canary | Modelpin',
  notFound: 'Page not found | Modelpin',
};
export const H = { about: 'About.', security: 'Security.', privacy: 'Privacy.', legal: 'Legal.', a11y: 'Accessibility.', canary: 'Modelpin daily canary.' }; // NEW headings
export const CANARY_TEXT = [
  "Every day, each model below is replayed on Modelpin's open example suite (examples/suite, every scenario 5 times) and compared with a recording of the same model made on the baseline date shown.",
  'A flag means the model behaved differently from its own earlier recording: either its host changed what the model does under the same name, or Modelpin raised a false alarm. Both are published here. This page measures change, not quality, and ranks no model.',
  "Compared: tool calls, refusals and the suite's text checks. Not compared: meaning, because no judge model runs here, so an answer that says something different in the same shape would not be flagged.",
  'Free-tier hosts; the reports carry every setting.',
];
/** NEW: the canary's generated summary line (decision C6). */
export const CANARY_SUMMARY = (n: number, first: string, last: string, models: number, results: Record<string, number>) =>
  `${n} runs from ${fmtDate(first)} to ${fmtDate(last)} on ${models} models: ${Object.entries(results).map(([k, v]) => `${v} ${k}`).join(', ')}.`;
export const CANARY_COLS = ['Date (UTC)', 'Model', 'Host', 'Baseline', 'Result', 'Scenarios', 'Modelpin', 'Reports'];
export const CANARY_REPORT = ['report', 'plain English'];
export const CANARY_RAW = 'All runs as JSON';
export const COUNT_WORDS: Record<string, string> = { unchanged: 'no change', changed_minor: 'minor', regression: 'regression', could_not_measure: 'could not measure' };
export const LEGAL_LICENCE = // NEW, from C19 and decision T1
  "The Modelpin code (the CLI, engine, registry, Reports and the GitHub Action) is Apache-2.0, and so is this site's code. This site's text and design are copyright 2026 Samartha Puthraya, and the wordmark is not licensed for reuse.";
export const C36_SOURCE = 'Source: docs.github.com, "What is GitHub Pages", Data collection, read 1 Dec 2026.'; // NEW, the C36 source
export const CONTACT_LINE = 'Questions about this page: contact@modelpin.app.'; // NEW
export const SECURITY_REPORT = 'Report a vulnerability'; // NEW
export const SECURITY_POLICY = 'The security policy (SECURITY.md)'; // NEW
export const A11Y_GAPS = // NEW, asked for by the claims review (C38)
  'Automated checks cover only part of WCAG 2.2 AA. The manual keyboard and screen-reader pass (NVDA on Windows, VoiceOver on iOS) is not done yet. The 3D balance is described in text beside it; the scene itself cannot be explored with a screen reader.';
export const A11Y_CONTACT = 'Found a barrier? Email contact@modelpin.app and name the page.'; // NEW
export const A11Y_COLS = ['Check', 'What it measures', 'Result'];
export const A11Y_CHECKS: Record<string, string> = { // NEW, read by scripts/a11y_results.mjs
  probe: 'Contrast, keyboard focus, names and headings, tap targets, overflow at 320 and 390 px, motion and type sizes, on sample pages',
  lighthouse: 'Lighthouse accessibility, performance, best practices and SEO: 95 or more on mobile and desktop',
  'html-validate': 'Valid HTML, including its WCAG rules, on every page',
  weight: 'Page weight and script budgets on every page',
  balance: 'The balance: keyboard selection, the announced verdict, one cycle then stop, reduced motion',
  filter: 'The registry filter and its empty state',
};
export const A11Y_RESULT = (n: number, at: string) => `Passed, ${at.slice(0, 10)}`; // NEW
export const NOT_FOUND = "This page doesn't exist."; // spec 6
export const NOT_FOUND_SEARCH = 'Look up a model id in the registry'; // NEW
export const NOT_FOUND_GO = 'Search'; // NEW
export const ABOUT_DISCUSS = 'GitHub Discussions'; // NEW link labels
export const ABOUT_EMAIL = 'contact@modelpin.app';
export const ABOUT_LINKEDIN = ['LinkedIn', 'https://www.linkedin.com/in/samarthputhraya/']; // owner, 2026-12-01

// ---- Slice 5: docs, method, reports, changelog (rendered from the release). NEW lines. ----
export const DOC_FROM = (source: string, version: string) => ['From', `at modelpin ${version}.`]; // "From <file> at modelpin 0.5.7."
export const DOC_ON_PAGE = 'On this page';
export const DOC_NAV_LABEL = 'Docs, method and reports';
export const REPORTS_HEAD = 'Reports.';
// The Shutdown Census replays no suite: it read public code and sent single requests (MP-506). Two lines
// of the social image hold about 140 letters, and the last words must not be cut.
export const REPORTS_REST =
  'Measurements from open suites, public code and OpenAI API requests, with the method and dates. Measurement and opinion, never a ranking.';
/** A Report whose evidence is from more than one day says so; the others ran on one day. */
const REPORT_DATES: Record<string, string> = {
  'modelpin-shutdown-census-1': 'Census run 25 Dec 2026; API requests sent 29 Nov and 26 Dec 2026.',
};
export const REPORT_RUN = (slug: string, runDate: string) => REPORT_DATES[slug] ?? `Run ${fmtDate(runDate)}.`;
export const CHANGELOG_TITLE = 'Changelog';
export const CHANGELOG_DESC = (version: string, date: string) => `Every released version of Modelpin, newest first. Latest: ${version}, ${date}.`;
export const RELEASED = (date: string) => `Released ${date}.`;
export const LLMS_INTRO = "Modelpin is an open-source CLI and GitHub Action. Its registry lists model retirement dates read from the vendors' own pages.";

// ---- Labels (interface words; approved with the preview) ----
export const L = {
  skip: 'Skip to content',
  menu: 'Menu',
  home: 'Modelpin home',
  runDemo: 'Run the demo',
  github: 'GitHub',
  registry: 'Registry',
  docs: 'Docs',
  reports: 'Reports',
  method: 'Method',
  changelog: 'Changelog',
  breadcrumb: 'Breadcrumb',
  status: 'Status',
  shutdown: 'Shutdown',
  deprecated: 'Deprecated',
  replacement: 'Replacement',
  aliases: 'Aliases',
  aliasOf: 'Alias of',
  family: 'Family',
  modality: 'Modality',
  source: 'Source',
  read: 'Read',
  note: 'Registry note',
  quickstart: 'Quickstart',
  homeLink: 'Home',
  privacy: 'Privacy',
  legal: 'Legal',
  a11y: 'Accessibility',
  none: 'None announced',
  copied: 'Copied',
  balanceAlt: "A balance weighing 5 runs of today's model against 5 runs of the new model, scenario by scenario.",
  previous: 'Previous models',
  next: 'Next models',
  scenarios: 'The five example scenarios',
  terminal: 'Output of the last demo command',
  filter: 'Filter the registry',
  apply: 'Filter',
  vendor: 'Vendor',
  allVendors: 'All vendors',
  anyStatus: 'Any status',
  search: 'Model id',
  searchHint: 'gpt-4o, claude, gemini',
  colModel: 'Model id',
  colLeft: 'Countdown',
  colRead: 'Read from',
  colIds: 'Model ids',
  earliest: 'earliest date', // beside a Gemini API date in the day-by-day table
  shutdowns: 'Shutdown dates',
  byDay: 'Shutdown dates, day by day',
  feed: 'Atom feed of shutdown dates',
  json: 'The registry as JSON',
  reportsFeed: 'Atom feed of Reports',
  changelogFeed: 'Atom feed of releases',
};
