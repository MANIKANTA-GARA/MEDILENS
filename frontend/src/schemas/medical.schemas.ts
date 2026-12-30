import { z } from 'zod';

export const SUPPORTED_LANGUAGES = ['en', 'te', 'hi', 'ta', 'kn', 'ml', 'bn', 'mr'] as const;
export const SupportedLanguageSchema = z.enum(SUPPORTED_LANGUAGES);
export type SupportedLanguage = z.infer<typeof SupportedLanguageSchema>;

export const LANGUAGE_LIST: Array<{
  code: SupportedLanguage;
  name: string;
  nativeName: string;
  bcp47: string;
  sampleLine: string;
}> = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English',
    bcp47: 'en-IN',
    sampleLine: 'Your medical report explained in simple English.',
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    bcp47: 'te-IN',
    sampleLine: 'మీ వైద్య నివేదికలను సులభమైన తెలుగులో అర్థం చేసుకోండి.',
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिन्दी',
    bcp47: 'hi-IN',
    sampleLine: 'अपनी मेडिकल रिपोर्ट को सरल हिन्दी भाषा में समझें।',
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    bcp47: 'ta-IN',
    sampleLine: 'உங்கள் மருத்துவ அறிக்கையை எளிய தமிழில் புரிந்து கொள்ளுங்கள்.',
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    bcp47: 'kn-IN',
    sampleLine: 'ನಿಮ್ಮ ವೈದ್ಯಕೀಯ ವರದಿಯನ್ನು ಸರಳ ಕನ್ನಡದಲ್ಲಿ ತಿಳಿಯಿರಿ.',
  },
  {
    code: 'ml',
    name: 'Malayalam',
    nativeName: 'മലയാളം',
    bcp47: 'ml-IN',
    sampleLine: 'നിങ്ങളുടെ മെഡിക്കൽ റിപ്പോർട്ട് ലളിതമായ മലയാളത്തിൽ മനസ്സിലാക്കുക.',
  },
  {
    code: 'bn',
    name: 'Bengali',
    nativeName: 'বাংলা',
    bcp47: 'bn-IN',
    sampleLine: 'আপনার মেডিকেল রিপোর্ট সহজ বাংলায় বুঝুন।',
  },
  {
    code: 'mr',
    name: 'Marathi',
    nativeName: 'मराठी',
    bcp47: 'mr-IN',
    sampleLine: 'तुमचा वैद्यकीय अहवाल सोप्या मराठीत समजून घ्या.',
  },
];

export const DocumentTypeSchema = z.enum([
  'LAB_REPORT',
  'IMAGING_REPORT',
  'PRESCRIPTION',
  'MEDICINE_PACKAGING',
  'UNKNOWN',
]);
export type DocumentType = z.infer<typeof DocumentTypeSchema>;

export const LabStatusSchema = z.enum([
  'NORMAL',
  'HIGH',
  'LOW',
  'OUT_OF_RANGE',
  'UNKNOWN',
  'NEEDS_REVIEW',
]);
export type LabStatus = z.infer<typeof LabStatusSchema>;

export const VerificationStatusSchema = z.enum([
  'VERIFIED',
  'REFERENCE_MATCHED',
  'UNVERIFIED',
  'NEEDS_MANUAL_CONFIRMATION',
  'NEEDS_REVIEW',
]);
export type VerificationStatus = z.infer<typeof VerificationStatusSchema>;

export const LoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const RegisterSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Enter your full name').max(120),
    email: z.string().trim().email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
    acceptedTerms: z.literal(true, {
      errorMap: () => ({ message: 'Please accept the privacy policy and medical disclaimer' }),
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const ForgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
});

export const PhoneOtpCodeSchema = z.object({
  token: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit verification code sent to your mobile number'),
});

export const ResetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be 72 characters or fewer')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/\d/, 'Include at least one number'),
    confirmPassword: z.string().min(1, 'Confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const SAFETY_DISCLAIMER_TEXT =
  'This explanation is generated to help you understand medical information. It is not a medical diagnosis or a substitute for professional medical advice. Please consult a qualified healthcare professional for interpretation and treatment decisions.';
