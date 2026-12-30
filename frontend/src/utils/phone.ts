export interface PhoneCountryOption {
  iso: string;
  label: string;
  dialCode: string;
  minDigits: number;
  maxDigits: number;
  example: string;
}

export const PHONE_COUNTRIES: PhoneCountryOption[] = [
  { iso: 'IN', label: 'India (+91)', dialCode: '+91', minDigits: 10, maxDigits: 10, example: '9876543210' },
  { iso: 'US', label: 'United States (+1)', dialCode: '+1', minDigits: 10, maxDigits: 10, example: '2025550143' },
  { iso: 'GB', label: 'United Kingdom (+44)', dialCode: '+44', minDigits: 10, maxDigits: 11, example: '7911123456' },
  { iso: 'AE', label: 'UAE (+971)', dialCode: '+971', minDigits: 9, maxDigits: 9, example: '501234567' },
  { iso: 'SG', label: 'Singapore (+65)', dialCode: '+65', minDigits: 8, maxDigits: 8, example: '81234567' },
  { iso: 'AU', label: 'Australia (+61)', dialCode: '+61', minDigits: 9, maxDigits: 9, example: '412345678' },
  { iso: 'DE', label: 'Germany (+49)', dialCode: '+49', minDigits: 10, maxDigits: 11, example: '15123456789' },
  { iso: 'JP', label: 'Japan (+81)', dialCode: '+81', minDigits: 10, maxDigits: 10, example: '9012345678' },
];

export const DEFAULT_PHONE_COUNTRY = PHONE_COUNTRIES[0]!;

export function sanitizePhoneDigits(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function normalizeToE164(
  dialCode: string,
  localInput: string
): { e164: string | null; error: string | null } {
  const country = PHONE_COUNTRIES.find((c) => c.dialCode === dialCode) ?? DEFAULT_PHONE_COUNTRY;
  const cleanDial = country.dialCode.replace(/\D/g, '');
  let digits = sanitizePhoneDigits(localInput);

  // Strip trunk leading zero when entered with country code selected (common in India/UK)
  if (digits.length > country.minDigits && digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }

  // Strip pasted duplicate country code if user pasted +919876543210 into the local input
  if (digits.startsWith(cleanDial) && digits.length >= cleanDial.length + country.minDigits) {
    digits = digits.slice(cleanDial.length);
  }

  if (!digits) {
    return { e164: null, error: 'Enter your mobile number.' };
  }

  if (digits.length < country.minDigits || digits.length > country.maxDigits) {
    const req =
      country.minDigits === country.maxDigits
        ? `${country.minDigits} digits`
        : `${country.minDigits}-${country.maxDigits} digits`;
    return {
      e164: null,
      error: `Enter a valid ${req} mobile number for ${country.label}.`,
    };
  }

  const e164 = `+${cleanDial}${digits}`;
  if (!/^\+[1-9]\d{6,14}$/.test(e164)) {
    return { e164: null, error: 'Enter a valid international phone number.' };
  }

  return { e164, error: null };
}

export function maskPhoneNumber(e164OrRaw: string): string {
  const clean = e164OrRaw.trim();
  if (clean.length <= 6) return clean;
  const knownCountry = [...PHONE_COUNTRIES]
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find((c) => clean.startsWith(c.dialCode));
  const prefixMatch = knownCountry ? knownCountry.dialCode : clean.match(/^(\+\d{1,2})/)?.[1] || '';
  const prefix = prefixMatch ? `${prefixMatch} ` : '';
  const tail = clean.slice(-4);
  const middleLen = Math.max(4, clean.length - prefixMatch.length - 4);
  return `${prefix}${'•'.repeat(middleLen)}${tail}`;
}
