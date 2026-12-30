import type { LabStatus } from '../schemas/medical.schemas.js';
import { normalise } from './text.js';

export interface ParsedRange {
  lower: number | null;
  upper: number | null;
  lowerInclusive: boolean;
  upperInclusive: boolean;
  unit: string | null;
}

/**
 * Reads one unambiguous number. Refuses comma-decimals ("10,5"), scientific notation ("3 x 10^6"),
 * and leading-zero artifacts like "04" where photo OCR often dropped the decimal point from "0.4".
 */
export function parseNumber(raw: string): number | null {
  const s = raw.trim();
  if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s) || /^\d{1,2}(,\d{2})+,\d{3}(\.\d+)?$/.test(s)) {
    return Number(s.replace(/,/g, ''));
  }
  if (/^[+-]?0\d/.test(s)) return null;
  return /^[+-]?(\d+(\.\d+)?|\.\d+)$/.test(s) ? Number(s) : null;
}

const NUM = String.raw`(\d[\d,]*(?:\.\d+)?|\.\d+)`;
const UNIT = String.raw`\s*([^\d\s<>≤≥()\[\]:;,-][^\s()\[\]:;,]*(?:\s?\/\s?[^\s()\[\]:;,]+)*)?`;

/**
 * Parses a single unambiguous printed reference range.
 * Multi-tier tables (e.g. "Normal <5.7, Prediabetes 5.7-6.4") return null to avoid false comparisons.
 */
export function parseReferenceRange(raw: string | null | undefined): ParsedRange | null {
  if (!raw) return null;
  const s = normalise(raw)
    .replace(/<=|=</g, '≤')
    .replace(/>=|=>/g, '≥')
    .replace(/^[([\s]+|[)\]\s.]+$/g, '')
    .replace(
      /^(?:(?:biological )?ref(?:erence)?\.?(?: (?:range|interval))?|normal(?: range)?|desirable|adults?)\s*[:=-]?\s*/,
      ''
    );

  if (!s || /not\s*provided|unavailable|n\/a|none/i.test(s)) return null;
  const num = (v: string) => parseNumber(v);

  let m = s.match(new RegExp(`^${NUM}${UNIT}\\s*(?:-|to)\\s*${NUM}${UNIT}$`));
  if (m && m[1] && m[3]) {
    const lower = num(m[1]);
    const upper = num(m[3]);
    if (lower === null || upper === null || lower > upper) return null;
    if (m[2] && m[4] && !sameUnit(m[2], m[4])) return null;
    return {
      lower,
      upper,
      lowerInclusive: true,
      upperInclusive: true,
      unit: m[4] ?? m[2] ?? null,
    };
  }

  m = s.match(new RegExp(`^(<|≤|up ?to|upto|less than|below|under)\\s*${NUM}${UNIT}$`));
  if (m && m[1] && m[2]) {
    const upper = num(m[2]);
    return upper === null
      ? null
      : {
          lower: null,
          upper,
          lowerInclusive: true,
          upperInclusive: /≤|up/.test(m[1]),
          unit: m[3] ?? null,
        };
  }

  m = s.match(new RegExp(`^(>|≥|more than|greater than|above|over|at least)\\s*${NUM}${UNIT}$`));
  if (m && m[1] && m[2]) {
    const lower = num(m[2]);
    return lower === null
      ? null
      : {
          lower,
          upper: null,
          lowerInclusive: /≥|at least/.test(m[1]),
          upperInclusive: true,
          unit: m[3] ?? null,
        };
  }

  return null;
}

/**
 * Selects the sex-specific segment from a printed range like "M: 13-17, F: 12-15"
 * only when the report explicitly states the patient's sex.
 */
export function selectRangeForSex(raw: string, sex: 'male' | 'female' | null): string | null {
  const s = raw.replace(/\s+/g, ' ').trim();
  const label = /\b(females?|women|f|males?|men|m)\b\s*[:=(-]?\s*/gi;
  const marks = [...s.matchAll(label)].filter((m) =>
    /^\s*[(\[]?\s*[<>≤≥]?\s*\d/.test(s.slice((m.index ?? 0) + m[0].length))
  );
  if (!marks.length) return s;
  if (!sex) return null;
  const isFemale = (t: string) => /^(f|w)/i.test(t);
  const parts = marks.map((m, i) => ({
    female: isFemale(m[1]!),
    text: s
      .slice((m.index ?? 0) + m[0].length, marks[i + 1]?.index ?? s.length)
      .replace(/^[(\[\s]+|[\s,;/|)\]]+$/g, ''),
  }));
  const matching = parts.filter((p) => p.female === (sex === 'female'));
  return matching.length === 1 ? matching[0]!.text : null;
}

const canonicalUnit = (u: string) =>
  normalise(u)
    .replace(/[\s.]/g, '')
    .replace(/[µμ]/g, 'u')
    .replace(/^mcg/, 'ug')
    .replace(/litre|liter/g, 'l')
    .replace(/cu\.?mm|cumm|mm3|mm³/g, 'mm3')
    .replace(/\*/g, 'x')
    .replace(/^gm(?=\/|%|$)/, 'g')
    .replace(/^gms(?=\/)/, 'g');

export const sameUnit = (a: string, b: string): boolean => canonicalUnit(a) === canonicalUnit(b);

/** Interprets a flag printed directly by the laboratory. */
export function readFlag(flag: string | null | undefined): 'HIGH' | 'LOW' | 'NORMAL' | 'ABNORMAL' | null {
  if (!flag) return null;
  const f = normalise(flag).replace(/[()[\]]/g, '');
  if (/^(h|hh|high|h\*|\*h|↑|above.*|elevated|raised)$/.test(f)) return 'HIGH';
  if (/^(l|ll|low|l\*|\*l|↓|below.*|decreased)$/.test(f)) return 'LOW';
  if (/^(n|normal|within.*|wnl)$/.test(f)) return 'NORMAL';
  if (/^(a|\*+|abnormal|out of range)$/.test(f)) return 'ABNORMAL';
  return null;
}

export interface StatusInput {
  value_text: string | null;
  unit: string | null;
  reference_range: string | null;
  printed_flag?: string | null;
  sex?: 'male' | 'female' | null;
}

export interface StatusResult {
  status: LabStatus;
  value: number | null;
  lower: number | null;
  upper: number | null;
  reason: string | null;
}

/** Deterministic lab status calculation using strictly what is printed on the report. */
export function calculateStatus(input: StatusInput): StatusResult {
  const flag = readFlag(input.printed_flag);
  const result = (
    status: LabStatus,
    reason: string | null,
    extra: Partial<StatusResult> = {}
  ): StatusResult => ({ status, reason, value: null, lower: null, upper: null, ...extra });

  const text = input.value_text?.trim();
  if (!text) return result('NEEDS_REVIEW', 'No value could be read for this test.');

  const bounded = normalise(text).match(/^(<|>)\s*([\d.,]+)$/);
  const value = bounded ? null : parseNumber(text);
  const looksNumeric = /^[\d.,\s]+$/.test(text) || /\d\s*[x×*^]\s*10/.test(text);
  if (value === null && !bounded && looksNumeric) {
    return result('NEEDS_REVIEW', 'The number format is ambiguous.');
  }

  const rawRange = input.reference_range?.trim();
  if (!rawRange || /not\s*provided|unavailable|n\/a/i.test(rawRange)) {
    if (flag === 'ABNORMAL') {
      return result('OUT_OF_RANGE', 'The laboratory marked this result, but no range is printed.', { value });
    }
    return result('UNKNOWN', 'Reference range not provided.', { value });
  }

  const chosen = selectRangeForSex(rawRange, input.sex ?? null);
  if (chosen === null) {
    return result('UNKNOWN', 'The range depends on sex, which the report does not state clearly.', { value });
  }

  const range = parseReferenceRange(chosen);
  if (!range) {
    if (value === null && !bounded && !/\d/.test(chosen)) {
      return normalise(text) === normalise(chosen)
        ? result('NORMAL', null)
        : flag === 'ABNORMAL' || flag === 'HIGH' || flag === 'LOW'
          ? result('OUT_OF_RANGE', null)
          : result('UNKNOWN', 'This result is qualitative and cannot be compared automatically.');
    }
    return result(
      'UNKNOWN',
      'The printed range has multiple levels or cannot be compared automatically.',
      { value }
    );
  }

  const limits = { value, lower: range.lower, upper: range.upper };
  if (range.unit && input.unit && !sameUnit(range.unit, input.unit)) {
    return result('NEEDS_REVIEW', 'The unit of the value and the unit of the range differ.', limits);
  }

  let status: LabStatus;
  if (bounded) {
    const limit = parseNumber(bounded[2]!);
    if (limit === null) return result('NEEDS_REVIEW', 'The number format is ambiguous.', limits);
    if (bounded[1] === '<' && range.lower !== null && limit <= range.lower) status = 'LOW';
    else if (bounded[1] === '<' && range.lower === null && range.upper !== null && limit <= range.upper) status = 'NORMAL';
    else if (bounded[1] === '>' && range.upper !== null && limit >= range.upper) status = 'HIGH';
    else if (bounded[1] === '>' && range.upper === null && range.lower !== null && limit >= range.lower) status = 'NORMAL';
    else return result('UNKNOWN', 'The laboratory reported a limit rather than an exact value.', limits);
  } else if (value === null) {
    return result('NEEDS_REVIEW', 'The value is not a plain number.', limits);
  } else if (range.lower !== null && (range.lowerInclusive ? value < range.lower : value <= range.lower)) {
    status = 'LOW';
  } else if (range.upper !== null && (range.upperInclusive ? value > range.upper : value >= range.upper)) {
    status = 'HIGH';
  } else {
    status = 'NORMAL';
  }

  const conflict =
    (flag === 'HIGH' && status !== 'HIGH') ||
    (flag === 'LOW' && status !== 'LOW') ||
    (flag === 'NORMAL' && status !== 'NORMAL') ||
    (flag === 'ABNORMAL' && status === 'NORMAL');
  if (conflict) {
    return result('NEEDS_REVIEW', "The laboratory's printed flag does not match the printed range.", limits);
  }

  return result(status, null, limits);
}
