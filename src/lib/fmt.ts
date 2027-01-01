// Formatting with no imports, so the gates can unit-test it under plain Node.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-14" -> "14 Jan 2027" (voice rule V9). */
export function fmtDate(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "2027-01-14" -> "14 January 2027": the date a shutdown day's page is about, as people search for it. */
export function fmtDateLong(iso: string): string {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return `${d} ${LONG[m - 1]} ${y}`;
}

/** "2026-12-18T05:23:00Z" -> "2026-12-18 05:23 UTC" (build stamps, V9). */
export function fmtStamp(iso: string): string {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

const WORDS = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'];

/** 4 -> "Four" (counts written as words at the start of a sentence). */
export function countWord(n: number): string {
  return WORDS[n] ?? String(n);
}
