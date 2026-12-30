import { describe, expect, it } from 'vitest';
import { pickVoice, splitForCloudTts, toSpeechChunks } from '../utils/speech';

const makeVoice = (lang: string) => ({ lang, name: lang }) as SpeechSynthesisVoice;

describe('Multilingual speech utilities', () => {
  it('splits on Latin and Indic sentence boundaries without breaking decimals', () => {
    expect(
      toSpeechChunks([{ id: 'a', text: 'Value 10.5 is low. See a doctor.' }]).map((c) => c.text)
    ).toEqual(['Value 10.5 is low.', 'See a doctor.']);

    expect(
      toSpeechChunks([{ id: 'b', text: 'यह मान कम है। डॉक्टर से बात करें।' }])
    ).toHaveLength(2);
  });

  it('bounds long speech passages while preserving every word', () => {
    const text = 'word '.repeat(120).trim();
    const chunks = toSpeechChunks([{ id: 'long', text }]);
    expect(chunks.every((c) => c.text.length <= 181)).toBe(true);
    expect(chunks.map((c) => c.text).join(' ')).toBe(text);
  });

  it('prefers Indian variant and refuses cross-language voice fallback', () => {
    expect(pickVoice([makeVoice('en-US'), makeVoice('en_IN')], 'en')?.lang).toBe('en_IN');
    expect(pickVoice([makeVoice('en-US')], 'te')).toBeNull();
    expect(pickVoice([makeVoice('te-IN')], 'te')?.lang).toBe('te-IN');
  });

  it('splits very long explanations for cloud TTS into fast timeout-safe segments', () => {
    const longSentence = 'Hemoglobin measures oxygen carrying capacity in red blood cells. '.repeat(25);
    const segments = splitForCloudTts(longSentence);
    expect(segments.length).toBeGreaterThan(1);
    expect(segments.every((s) => s.length <= 280)).toBe(true);
  });
});
