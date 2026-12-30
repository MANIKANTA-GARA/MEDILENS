/** Parses a printed medicine expiry date into ISO YYYY-MM-DD, refusing ambiguous dd/mm vs mm/dd formats. */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export function parseExpiry(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const s = raw.toLowerCase().replace(/\s+/g, ' ');
  const build = (y: string, m: number, d?: number) => {
    const year = y.length === 2 ? 2000 + Number(y) : Number(y);
    if (m < 1 || m > 12 || year < 2000 || year > 2099) return null;
    const last = new Date(Date.UTC(year, m, 0)).getUTCDate();
    if (d !== undefined && (d < 1 || d > last)) return null;
    return `${year}-${String(m).padStart(2, '0')}-${String(d ?? last).padStart(2, '0')}`;
  };

  let m = s.match(/(?<!\d)(20\d{2})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?(?!\d)/);
  if (m) return build(m[1]!, Number(m[2]), m[3] ? Number(m[3]) : undefined);

  m = s.match(/(?<![\d/.-])(\d{1,2})\s?[-/.]\s?(20\d{2}|\d{2})(?![\d/.-])/);
  if (m) return build(m[2]!, Number(m[1]));

  m = s.match(/([a-z]{3})[a-z]*\.?[ -/]*(20\d{2}|\d{2})(?!\d)/);
  if (m && MONTHS.includes(m[1]!)) return build(m[2]!, MONTHS.indexOf(m[1]!) + 1);

  return null;
}
