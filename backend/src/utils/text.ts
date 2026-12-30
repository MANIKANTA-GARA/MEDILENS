/** Text normalization and document-grounding helpers for clinical safety verification. */

const ZERO_CODEPOINTS = [0x0966, 0x09e6, 0x0be6, 0x0c66, 0x0ce6, 0x0d66]; // Devanagari, Bengali, Tamil, Telugu, Kannada, Malayalam

/** Converts Indic digits (Devanagari, Bengali, Tamil, Telugu, Kannada, Malayalam) to ASCII 0-9. */
export function asciiDigits(text: string): string {
  return text.replace(
    /[\u0966-\u096f\u09e6-\u09ef\u0be6-\u0bef\u0c66-\u0c6f\u0ce6-\u0cef\u0d66-\u0d6f]/g,
    (ch) => {
      const code = ch.codePointAt(0)!;
      const zero = ZERO_CODEPOINTS.find((z) => code >= z && code <= z + 9)!;
      return String(code - zero);
    }
  );
}

export const normalise = (text: string): string =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

const squash = (text: string) => normalise(text).replace(/[^\p{L}\p{N}.<>%/+-]/gu, '');

/**
 * True when `needle` appears in `source`, ignoring case, spacing, and punctuation.
 * Numeric tokens are matched with boundary awareness so "10" does not match "10.5".
 */
export function appearsIn(needle: string, source: string): boolean {
  const n = squash(needle);
  if (!n) return false;
  const hay = squash(source);
  if (!/^[<>]?[\d.]+$/.test(n)) return hay.includes(n);
  const number = n.replace(/^[<>]/, '').replace(/[.]/g, '\\.');
  return new RegExp(`(?<![\\d.])${number}(?![\\d]|\\.\\d)`).test(
    normalise(source).replace(/(\d),(?=\d)/g, '$1')
  );
}

/** Share of the needle's words that occur in the source (tolerant of OCR line breaks). */
export function wordOverlap(needle: string, source: string): number {
  const words = (t: string) =>
    normalise(t)
      .match(/[\p{L}\p{N}.]+/gu)
      ?.map((w) => w.replace(/\.+$/, ''))
      .filter(Boolean) ?? [];
  const wanted = words(needle);
  if (!wanted.length) return 0;
  const have = new Set(words(source));
  return wanted.filter((w) => have.has(w)).length / wanted.length;
}

/** All numbers in a passage as canonical sorted strings (with Indian/Western digit grouping stripped). */
export function numbersIn(text: string): string[] {
  return (asciiDigits(text).match(/\d+(?:[.,]\d+)*/g) ?? [])
    .map((n) => (/^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(n) ? n.replace(/,/g, '') : n))
    .sort();
}

/** Extracts verbatim urgent or critical wording printed in the source document, ignoring negations/boilerplate. */
export function findUrgentNotice(text: string): string | null {
  const flat = text.replace(/\r/g, '');
  const sentences = flat
    .split(/\n|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const urgent =
    /\b(critical (?:value|result|finding|alert|high|low)s?|panic (?:value|level)s?|urgent(?:ly)?|emergen(?:t|cy)|life[- ]threatening|immediate(?:ly)? (?:medical |clinical |attention|review|referral|evaluation|consult\w*|inform\w*|notif\w*|contact))/i;
  const negated =
    /\b(no|not|non|without|nil|absence of|rule[sd]? out)\b[^.]{0,40}\b(critical|panic|urgent|emergen|life|immediate)|non[- ]urgent|in (?:case of|an) emergency|emergency (?:contact|department phone|number|helpline|services available)|24.?(?:x|\/|hours)/i;
  const hits = sentences.filter((s) => urgent.test(s) && !negated.test(s));
  return hits.length ? [...new Set(hits)].slice(0, 3).join(' ').slice(0, 800) : null;
}
