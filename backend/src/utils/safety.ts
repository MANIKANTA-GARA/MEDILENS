import { normalise } from './text.js';

const CONDITIONS = String.raw`(?:diabetes|diabetic|pre-?diabetes|anaemi\w*|anemi\w*|cancer|tumou?r|leuk\w+|hypothyroid\w*|hyperthyroid\w*|infection|pneumonia|tuberculosis|hepatitis|cirrhosis|arthritis|kidney (?:disease|failure)|liver (?:disease|failure)|heart (?:disease|failure|attack)|stroke|fracture|\w+ (?:syndrome|disease|disorder|deficiency))`;

const UNSAFE = [
  new RegExp(
    String.raw`\byou (?:do |may |might |probably |likely |clearly |definitely |certainly )*(?:have|suffer from|are suffering from|are|got|developed) (?:an? |the |mild |severe |early |some |iron[- ]deficiency )*${CONDITIONS}\b`
  ),
  new RegExp(
    String.raw`\b(?:this|it|which|result|value|report) (?:\w+ )?(?:confirms|proves|means|diagnoses|shows) (?:that )?you have\b`
  ),
  /\b(?:you should|you must|you need to|please|we recommend|i recommend|try to) (?:\w+ )?(?:start|stop|increase|decrease|reduce|change|double|skip|discontinue)(?:ing)? (?:taking |using )?(?:your |the |this |any )?(?:medicines?|medications?|tablets?|doses?|dosage|treatment|insulin|drugs?)\b/,
  /\b(?:you should|you must|you need to|please|we recommend|i recommend) (?:take|use|apply|inject) (?:\w+ ){0,3}?\d/,
  /\btake (?:\d+|one|two|three|half) (?:\w+ )?(?:tablets?|capsules?|pills?|ml|mg|times|teaspoons?)\b/,
];

const MEASURE =
  /(\d+(?:[.,]\d+)*)\s*(?:%|(?:mg|g|gm|mcg|µg|ug|ng|pg|mmol|µmol|umol|meq|miu|µiu|iu|u|cells|million|lakh|fl|mm)\b(?:\s?\/\s?\w+)?)/gi;

const splitSentences = (text: string) => text.split(/(?<=[.!?])\s+/).filter((s) => s.trim());

/** English sentences that read as a diagnosis or treatment/dosage directive. */
export const unsafeSentences = (text: string): string[] =>
  splitSentences(text).filter((s) => UNSAFE.some((re) => re.test(normalise(s))));

/** Measurements quoted in an explanation that are absent from the source document. */
export function inventedMeasurements(text: string, source: string): string[] {
  const known = normalise(source).replace(/(\d),(?=\d)/g, '$1').match(/\d+(?:\.\d+)?/g) ?? [];
  const have = new Set(known.map(Number));
  return [...text.matchAll(MEASURE)]
    .map((m) => m[1]!)
    .filter((n) => !have.has(Number(n.replace(/,/g, ''))));
}

export const isUnsafe = (text: string, source: string): boolean =>
  unsafeSentences(text).length > 0 || inventedMeasurements(text, source).length > 0;

/** Filters out unsafe or hallucinated-measurement sentences; returns fallback if nothing safe remains. */
export function makeSafe(text: string, source: string, fallback: string): string {
  const kept = splitSentences(text).filter((s) => !isUnsafe(s, source));
  return kept.join(' ').trim() || fallback;
}

/** True when a follow-up question asks for a medical diagnosis or treatment decision. */
export const asksForMedicalDecision = (question: string): boolean =>
  /\b(do i have|have i got|am i (?:\w+ )?(?:sick|ill|dying|diabetic|an[a]?emic|healthy|ok|okay|fine)|diagnos|should i (?:take|stop|start|change|increase|reduce|skip|continue|worry)|can i (?:take|stop|start|change|skip|double)|what (?:medicine|medication|dose|dosage|treatment|tablet)|which (?:medicine|medication|tablet)|how (?:much|many|often) .*(?:take|dose|tablet)|cure|treat(?:ment)?|prescri|is it (?:serious|dangerous|cancer))\b/i.test(
    question
  );
