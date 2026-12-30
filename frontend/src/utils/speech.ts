import { LANGUAGE_LIST, type SupportedLanguage } from '../schemas/medical.schemas';

export interface SpeechChunk {
  id: string;
  text: string;
}

const MAX_CHUNK_LEN = 180;

/** Splits text into bounded utterances across Latin and Indic punctuation without splitting decimals. */
export function toSpeechChunks(
  passages: Array<{ id: string; text: string }>,
  maxChunkLen = MAX_CHUNK_LEN
): SpeechChunk[] {
  return passages.flatMap(({ id, text }) => {
    const pieces: string[] = [];
    for (const sentence of text.split(/(?<=[.!?\u0964])\s+|\n+/)) {
      let rest = sentence.trim();
      while (rest.length > maxChunkLen) {
        const cut = Math.max(rest.lastIndexOf(', ', maxChunkLen), rest.lastIndexOf(' ', maxChunkLen));
        const at = cut > Math.min(40, Math.floor(maxChunkLen / 2)) ? cut + 1 : maxChunkLen;
        pieces.push(rest.slice(0, at).trim());
        rest = rest.slice(at).trim();
      }
      if (rest) pieces.push(rest);
    }
    return pieces.map((p) => ({ id, text: p }));
  });
}

/** Groups text into fast, timeout-safe segments (~280 chars each, preserving sentence boundaries). */
export function splitForCloudTts(text: string, maxChars = 280): string[] {
  const cleaned = text.trim();
  if (!cleaned) return [];
  if (cleaned.length <= maxChars) return [cleaned];

  const smallChunks = toSpeechChunks([{ id: 'tts', text: cleaned }], Math.min(220, maxChars));
  const grouped: string[] = [];
  let current = '';

  for (const chunk of smallChunks) {
    const candidate = current ? `${current} ${chunk.text}` : chunk.text;
    if (candidate.length > maxChars && current) {
      grouped.push(current);
      current = chunk.text;
    } else {
      current = candidate;
    }
  }
  if (current) grouped.push(current);
  return grouped;
}

/** Picks a voice strictly matching the target language, preferring Indian locale variants. */
export function pickVoice(
  voices: SpeechSynthesisVoice[],
  language: SupportedLanguage
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const meta = LANGUAGE_LIST.find((l) => l.code === language) ?? LANGUAGE_LIST[0]!;
  const tag = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const matches = voices.filter((v) => tag(v) === language || tag(v).startsWith(`${language}-`));
  return matches.find((v) => tag(v) === meta.bcp47.toLowerCase()) ?? matches[0] ?? null;
}
