// Text that comes from the engine release (README sections, docs, Reports, CHANGELOG, registry
// data) is data, never markup. These helpers have no imports, so the unit gate can test the exact
// functions the pages use (gates/static.mjs, unit()).

const ENTITY: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ENTITY[c]);
}

/**
 * Raw HTML inside the engine's Markdown (marked's `html` token, block or inline). Comments, such
 * as the README's `<!-- mp:smoke -->` markers, are dropped; anything else is shown as text, so a
 * link, form, redirect or script in a release document can never become live on the site.
 */
export function rawHtmlAsText(text: string): string {
  const rest = text.replace(/<!--[\s\S]*?(?:-->|$)/g, '');
  return rest.trim() ? escapeHtml(rest) : '';
}

/**
 * JSON for a `<script type="application/ld+json">` block. `<`, `>` and `&` become \u escapes, so
 * no string value can close the block (`</script>`) or open a comment; JSON.parse reads them back
 * unchanged. U+2028 and U+2029 are escaped too, for older JavaScript parsers.
 */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .split(String.fromCharCode(0x2028)).join('\\u2028')
    .split(String.fromCharCode(0x2029)).join('\\u2029');
}

/** A source link from the engine's registry data: only https or http URLs become links. */
export function safeHttpUrl(url: string): string | null {
  return /^https?:\/\//i.test(url.trim()) ? url.trim() : null;
}
