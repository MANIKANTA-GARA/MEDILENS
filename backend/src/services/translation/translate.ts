import type { SupportedLanguage, TranslationResult } from '../../schemas/medical.schemas.js';
import { translateExplanationWithAI } from '../gemini/geminiService.js';
import { numbersIn } from '../../utils/text.js';

/** Every number must survive translation unchanged (converting Indic digits to ASCII 0-9). */
export function numbersMatch(source: string, target: string): boolean {
  const a = [...new Set(numbersIn(source))];
  const b = [...new Set(numbersIn(target))];
  return a.length === b.length && a.every((n, i) => n === b[i]);
}

/**
 * Translates explanation summary, items, overall note, and doctor questions while verifying
 * that every numerical value survives intact. Any passage whose numbers changed is retried
 * once with strict instructions and falls back to English rather than displaying wrong numbers.
 */
export async function translateWithNumericVerification(params: {
  sourceLanguage: SupportedLanguage;
  targetLanguage: SupportedLanguage;
  originalExplanation: string;
  overallNote?: string;
  items: Array<{ key: string; text: string; important_note?: string }>;
  doctorQuestions: string[];
}): Promise<TranslationResult> {
  if (params.sourceLanguage === params.targetLanguage) {
    return {
      source_language: params.sourceLanguage,
      target_language: params.targetLanguage,
      translated_summary: params.originalExplanation,
      translated_overall_note: params.overallNote,
      translated_items: params.items.map((item) => ({
        key: item.key,
        translated_text: item.text,
        important_note: item.important_note,
      })),
      translated_doctor_questions: params.doctorQuestions,
      translation_verified: true,
      untranslated_keys: [],
    };
  }

  let attempt = await translateExplanationWithAI(params);
  const untranslated = new Set<string>();

  const summaryMatches = numbersMatch(params.originalExplanation, attempt.translated_summary);
  const sourceItemMap = new Map(params.items.map((i) => [i.key, i]));

  const badItems = params.items.filter((item) => {
    const translated = attempt.translated_items?.find((t) => t.key === item.key);
    if (!translated) return true;
    return !numbersMatch(item.text, translated.translated_text);
  });

  const badQuestions = params.doctorQuestions.filter((q, idx) => {
    const tq = attempt.translated_doctor_questions?.[idx];
    return !tq || !numbersMatch(q, tq);
  });

  // Retry once strictly if any number shifted during the first pass
  if (!summaryMatches || badItems.length > 0 || badQuestions.length > 0) {
    const retry = await translateExplanationWithAI({
      ...params,
      strictNumbers: true,
    });
    attempt = {
      ...attempt,
      translated_summary: summaryMatches ? attempt.translated_summary : retry.translated_summary,
      translated_overall_note: attempt.translated_overall_note || retry.translated_overall_note,
      translated_disclaimer: attempt.translated_disclaimer || retry.translated_disclaimer,
      translated_items: params.items.map((item) => {
        const first = attempt.translated_items?.find((t) => t.key === item.key);
        if (first && numbersMatch(item.text, first.translated_text)) return first;
        const second = retry.translated_items?.find((t) => t.key === item.key);
        return second ?? { key: item.key, translated_text: item.text, important_note: item.important_note };
      }),
      translated_doctor_questions: params.doctorQuestions.map((q, idx) => {
        const first = attempt.translated_doctor_questions?.[idx];
        if (first && numbersMatch(q, first)) return first;
        return retry.translated_doctor_questions?.[idx] ?? q;
      }),
    };
  }

  let finalSummary = attempt.translated_summary;
  if (!numbersMatch(params.originalExplanation, finalSummary)) {
    finalSummary = params.originalExplanation;
    untranslated.add('summary');
  }

  const finalItems = params.items.map((item) => {
    const tr = attempt.translated_items?.find((t) => t.key === item.key);
    if (!tr || !numbersMatch(item.text, tr.translated_text)) {
      untranslated.add(item.key);
      return {
        key: item.key,
        translated_text: item.text,
        important_note: item.important_note,
      };
    }
    const orig = sourceItemMap.get(item.key);
    const safeImportantNote =
      orig?.important_note && tr.important_note && !numbersMatch(orig.important_note, tr.important_note)
        ? orig.important_note
        : tr.important_note;
    return {
      key: item.key,
      translated_text: tr.translated_text,
      important_note: safeImportantNote,
    };
  });

  const finalQuestions = params.doctorQuestions.map((q, idx) => {
    const tq = attempt.translated_doctor_questions?.[idx];
    if (!tq || !numbersMatch(q, tq)) {
      untranslated.add(`question.${idx}`);
      return q;
    }
    return tq;
  });

  const verified = untranslated.size === 0 && attempt.translation_verified !== false;

  return {
    source_language: params.sourceLanguage,
    target_language: params.targetLanguage,
    translated_summary: finalSummary,
    translated_overall_note: attempt.translated_overall_note,
    translated_disclaimer: attempt.translated_disclaimer,
    translated_items: finalItems,
    translated_doctor_questions: finalQuestions,
    translation_verified: verified,
    untranslated_keys: Array.from(untranslated),
  };
}
