import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, FileText, HeartPulse, Pill, Volume2 } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { LANGUAGE_LIST, type SupportedLanguage } from '../../schemas/medical.schemas';
import { localizedStatusLabel } from '../../utils/labels';

export const SAMPLE_CBC_TRANSLATIONS: Record<SupportedLanguage, string> = {
  en: 'Your hemoglobin value (10.5 g/dL) is below the range printed on this sample report (12 to 16 g/dL). Hemoglobin is a protein in red blood cells that carries oxygen throughout your body.',
  te: 'మీ హిమోగ్లోబిన్ విలువ (10.5 g/dL) ఈ నమూనా నివేదికలో ముద్రించిన పరిధి (12 నుండి 16 g/dL) కంటే తక్కువగా ఉంది. హిమోగ్లోబిన్ మీ శరీరమంతా ఆక్సిజన్‌ను తీసుకువెళ్లే రక్త కణాల ప్రోటీన్.',
  hi: 'आपका हीमोग्लोबिन मान (10.5 g/dL) इस नमूना रिपोर्ट में दी गई सीमा (12 से 16 g/dL) से कम है। हीमोग्लोबिन लाल रक्त कोशिकाओं में मौजूद एक प्रोटीन है जो पूरे शरीर में ऑक्सीजन पहुंचाता है।',
  ta: 'உங்கள் ஹீமோகுளோபின் அளவு (10.5 g/dL) இந்த அறிக்கையில் அச்சிடப்பட்ட வரம்பை (12 முதல் 16 g/dL) விடக் குறைவாக உள்ளது. ஹீமோகுளோபின் உடல் முழுவதும் ஆக்சிஜனை எடுத்துச் செல்லும் புரதம் ஆகும்.',
  kn: 'ನಿಮ್ಮ ಹಿಮೋಗ್ಲೋಬಿನ್ ಮೌಲ್ಯ (10.5 g/dL) ಈ ವರದಿಯಲ್ಲಿ ಮುದ್ರಿಸಿದ ವ್ಯಾಪ್ತಿಗಿಂತ (12 ರಿಂದ 16 g/dL) ಕಡಿಮೆ ಇದೆ. ಹಿಮೋಗ್ಲೋಬಿನ್ ದೇಹದಾದ್ಯಂತ ಆಮ್ಲಜನಕವನ್ನು ಸಾಗಿಸುವ ಪ್ರೋಟೀನ್ ಆಗಿದೆ.',
  ml: 'നിങ്ങളുടെ ഹീമോഗ്ലോബിൻ മൂല്യം (10.5 g/dL) ഈ റിപ്പോർട്ടിൽ അച്ചടിച്ച പരിധിയേക്കാൾ (12 മുതൽ 16 g/dL) കുറവാണ്. ശരീരത്തിലുടനീളം ഓക്സിജൻ എത്തിക്കുന്ന പ്രോട്ടീനാണ് ഹീമോഗ്ലോബിൻ.',
  bn: 'আপনার হিমোগ্লোবিনের মান (10.5 g/dL) এই নমুনা রিপোর্টে ছাপা সীমার (12 থেকে 16 g/dL) চেয়ে কম। হিমোগ্লোবিন শরীর জুড়ে অক্সিজেন বহনকারী একটি প্রোটিন।',
  mr: 'तुमचे हिमोग्लोबिन मूल्य (10.5 g/dL) या अहवालात छापलेल्या मर्यादेपेक्षा (12 ते 16 g/dL) कमी आहे. हिमोग्लोबिन शरीरात ऑक्सिजन वाहून नेणारे प्रथिन आहे.',
};

interface HeroLineSegment {
  text: string;
  gold?: boolean;
}

const HERO_LINES: HeroLineSegment[][] = [
  [
    { text: 'Your ' },
    { text: 'Medical', gold: true },
  ],
  [{ text: 'Reports,', gold: true }],
  [{ text: 'Understood in' }],
  [{ text: 'Your Language.', gold: true }],
];

export function HeroSection() {
  const { user } = useAuth();
  const [previewLang, setPreviewLang] = useState<SupportedLanguage>('en');

  let charCursor = 0;

  return (
    <section className="relative overflow-hidden ml-surface-navy pt-28 pb-20 sm:pt-36 sm:pb-24">
      {/* Gentle drifting radial ambient glow matching dark navy canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-[#1C3B68]/60 blur-3xl ml-glow-drift"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 right-0 h-96 w-96 rounded-full bg-[#D8B52F]/10 blur-3xl ml-glow-drift"
        style={{ animationDelay: '3s' }}
      />

      {/* Subtle floating decorative medical icons */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-8 top-32 hidden text-white/[0.06] xl:block ml-float-gentle"
      >
        <HeartPulse className="h-12 w-12" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-12 top-28 hidden text-[#D8B52F]/15 lg:block ml-float-gentle"
        style={{ animationDelay: '1.8s' }}
      >
        <FileText className="h-10 w-10" />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-12 left-1/2 hidden text-white/[0.06] lg:block ml-float-gentle"
        style={{ animationDelay: '3.2s' }}
      >
        <Pill className="h-9 w-9" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 backdrop-blur-sm">
              <span className="h-1.5 w-1.5 rounded-full bg-[#D8B52F]" aria-hidden="true" />
              <span className="caption-3 uppercase tracking-widest text-[#D8B52F]">
                Core Product Promise
              </span>
            </div>

            <h1 className="heading-1 max-w-[680px] leading-[1.06] text-white">
              <span className="sr-only">Your Medical Reports, Understood in Your Language.</span>
              <span aria-hidden="true" className="block">
                {HERO_LINES.map((line, lineIdx) => (
                  <span key={lineIdx} className="block">
                    {line.map((segment, segIdx) =>
                      segment.text.split(/(\s+)/).map((token, tokIdx) => {
                        if (/^\s+$/.test(token)) {
                          return (
                            <span key={`${segIdx}-${tokIdx}`} className="inline-block">
                              &nbsp;
                            </span>
                          );
                        }
                        return (
                          <span
                            key={`${segIdx}-${tokIdx}`}
                            className={`inline-block whitespace-nowrap ${
                              segment.gold ? 'text-[#D8B52F]' : 'text-white'
                            }`}
                          >
                            {Array.from(token).map((ch, cIdx) => {
                              const delayMs = Math.min(charCursor++ * 16, 720);
                              return (
                                <span
                                  key={cIdx}
                                  className="inline-block overflow-hidden align-bottom"
                                >
                                  <span
                                    style={{ animationDelay: `${delayMs}ms` }}
                                    className="ml-letter-reveal"
                                  >
                                    {ch}
                                  </span>
                                </span>
                              );
                            })}
                          </span>
                        );
                      })
                    )}
                  </span>
                ))}
              </span>
            </h1>

            <p className="body-2 max-w-[680px] text-slate-300">
              Medical terms, laboratory ranges, and pharmacy labels belong in plain, compassionate
              language you and your family can read and hear without confusion.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link to={user ? '/upload' : '/register'} className="ml-btn-gold">
                <span>Get Started</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <a
                href="#how-it-works"
                className="inline-flex items-center justify-center rounded-lg border border-white/25 bg-[#1C3B68]/45 px-4 py-2 button-md text-white transition-all duration-300 ease-medilens hover:border-white/45 hover:bg-[#1C3B68]/80 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F]"
              >
                Learn More
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 caption-1 text-slate-300">
              <span className="inline-flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#D8B52F]" aria-hidden="true" />
                Zero permanent raw file storage by default
              </span>
              <span className="inline-flex items-center gap-2">
                <Volume2 className="h-4 w-4 text-[#D8B52F]" aria-hidden="true" />
                Voice playback included
              </span>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative pt-4">
              <span className="absolute right-6 top-0 z-10 inline-flex items-center rounded-full bg-[#D8B52F] px-3 py-1 caption-3 uppercase tracking-wider text-[#10213B] shadow-md">
                Sample Preview
              </span>

              <div className="rounded-2xl border border-white/15 bg-[#152D54]/85 p-6 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] backdrop-blur-sm transition-transform duration-500 ease-medilens hover:-translate-y-1 space-y-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="caption-4 text-[#9FB0C7]">Complete Blood Count</p>
                    <p className="title-1 font-semibold text-white">Laboratory Report</p>
                  </div>
                  <span
                    lang={previewLang}
                    className="rounded-full border border-rose-400/40 bg-rose-500/15 px-3 py-1 caption-3 text-rose-200"
                  >
                    {localizedStatusLabel('LOW', previewLang)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#1C3660]/70 p-4 sm:grid-cols-3">
                  <div>
                    <p className="caption-5 text-[#9FB0C7]">Test</p>
                    <p className="body-4 font-semibold text-white">Hemoglobin</p>
                  </div>
                  <div>
                    <p className="caption-5 text-[#9FB0C7]">Measured</p>
                    <p className="font-mono body-4 font-semibold text-rose-300">10.5 g/dL</p>
                  </div>
                  <div>
                    <p className="caption-5 text-[#9FB0C7]">Range</p>
                    <p className="font-mono body-5 text-white">12 to 16 g/dL</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5" role="group" aria-label="Preview language">
                  {LANGUAGE_LIST.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      lang={item.code}
                      aria-label={item.name}
                      aria-pressed={previewLang === item.code}
                      onClick={() => setPreviewLang(item.code)}
                      className={`rounded-full px-3 py-1 caption-4 transition-all duration-300 ease-medilens focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D8B52F] ${
                        previewLang === item.code
                          ? 'bg-[#D8B52F] font-semibold text-[#10213B] shadow-sm'
                          : 'border border-white/15 bg-white/5 text-slate-300 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      {item.nativeName}
                    </button>
                  ))}
                </div>

                <div className="flex items-stretch gap-3 rounded-xl border border-white/10 bg-[#1D355B]/75 p-4">
                  <span aria-hidden="true" className="w-[3px] shrink-0 rounded-full bg-[#D8B52F]" />
                  <p lang={previewLang} className="body-6 text-slate-100">
                    {SAMPLE_CBC_TRANSLATIONS[previewLang]}
                  </p>
                </div>

                <p className="caption-5 text-[#9FB0C7]">
                  Visual sample preview only. Always review real report values with a qualified
                  doctor.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
