import type { LabStatus, SupportedLanguage } from '../schemas/medical.schemas';

const STATUS_TRANSLATIONS: Record<SupportedLanguage, Record<LabStatus, string>> = {
  en: { HIGH: 'HIGH', LOW: 'LOW', NORMAL: 'NORMAL', OUT_OF_RANGE: 'OUT OF RANGE', UNKNOWN: 'UNKNOWN', NEEDS_REVIEW: 'NEEDS REVIEW' },
  te: { HIGH: 'ఎక్కువ', LOW: 'తక్కువ', NORMAL: 'సాధారణం', OUT_OF_RANGE: 'పరిధి బయట', UNKNOWN: 'తెలియదు', NEEDS_REVIEW: 'పరిశీలించండి' },
  hi: { HIGH: 'अधिक', LOW: 'कम', NORMAL: 'सामान्य', OUT_OF_RANGE: 'सीमा से बाहर', UNKNOWN: 'अज्ञात', NEEDS_REVIEW: 'जांचें' },
  ta: { HIGH: 'அதிகம்', LOW: 'குறைவு', NORMAL: 'இயல்பு', OUT_OF_RANGE: 'வரம்புக்கு வெளியே', UNKNOWN: 'தெரியவில்லை', NEEDS_REVIEW: 'சரிபார்க்கவும்' },
  kn: { HIGH: 'ಹೆಚ್ಚು', LOW: 'ಕಡಿಮೆ', NORMAL: 'ಸಾಮಾನ್ಯ', OUT_OF_RANGE: 'ಮಿತಿಯಿಂದ ಹೊರಗೆ', UNKNOWN: 'ತಿಳಿದಿಲ್ಲ', NEEDS_REVIEW: 'ಪರಿಶೀಲಿಸಿ' },
  ml: { HIGH: 'കൂടുതൽ', LOW: 'കുറവ്', NORMAL: 'സാധാരണം', OUT_OF_RANGE: 'പരിധിക്ക് പുറത്ത്', UNKNOWN: 'അറിയില്ല', NEEDS_REVIEW: 'പരിശോധിക്കുക' },
  bn: { HIGH: 'বেশি', LOW: 'কম', NORMAL: 'স্বাভাবিক', OUT_OF_RANGE: 'সীমার বাইরে', UNKNOWN: 'অজানা', NEEDS_REVIEW: 'যাচাই করুন' },
  mr: { HIGH: 'जास्त', LOW: 'कमी', NORMAL: 'सामान्य', OUT_OF_RANGE: 'मर्यादेबाहेर', UNKNOWN: 'माहित नाही', NEEDS_REVIEW: 'तपासा' },
};

export function localizedStatusLabel(status: LabStatus | string, language: SupportedLanguage = 'en'): string {
  const key = (status in STATUS_TRANSLATIONS.en ? status : 'UNKNOWN') as LabStatus;
  return STATUS_TRANSLATIONS[language]?.[key] ?? STATUS_TRANSLATIONS.en[key];
}

export function isDateInPast(isoDate: string | null | undefined): boolean {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const today = new Date().toISOString().slice(0, 10);
  return isoDate < today;
}
