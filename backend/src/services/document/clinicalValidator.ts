import {
  CONFIDENCE_THRESHOLD,
  SAFETY_DISCLAIMER_TEXT,
  type ExtractedLabTest,
  type ImagingExtractionResult,
  type LabExplanationResult,
  type LabExtractionResult,
  type LabStatus,
  type MedicineExtractionResult,
} from '../../schemas/medical.schemas.js';
import { parseExpiry } from '../../utils/dates.js';
import { calculateStatus, parseReferenceRange } from '../../utils/labStatus.js';
import { isUnsafe, makeSafe } from '../../utils/safety.js';
import { appearsIn, normalise, numbersIn, wordOverlap } from '../../utils/text.js';

export interface ParsedBounds {
  lower: number | null;
  upper: number | null;
}

export function parseReferenceBounds(rangeText: string | null | undefined): ParsedBounds {
  const parsed = parseReferenceRange(rangeText);
  if (!parsed) return { lower: null, upper: null };
  return { lower: parsed.lower, upper: parsed.upper };
}

function rowMismatch(name: string, value: string, source: string): boolean {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rows = source
    .split('\n')
    .filter((l) => normalise(l).includes(normalise(name)) && /\d/.test(l.replace(new RegExp(escaped, 'ig'), '')));
  return rows.length > 0 && !rows.some((l) => appearsIn(value, l));
}

function printedSex(claimed: string | null | undefined, source: string): 'male' | 'female' | null {
  if (!claimed) return null;
  const normClaim = claimed.trim().toLowerCase();
  const desired = normClaim.startsWith('f') ? 'female' : normClaim.startsWith('m') ? 'male' : null;
  if (!desired) return null;
  const printed =
    source.match(/\b(?:sex|gender)\b[^\n]{0,20}?\b(male|female|m|f)\b/i)?.[1] ??
    source.match(/\b\d{1,3}\s*(?:y|yrs?|years?)?\s*\/\s*(male|female|m|f)\b/i)?.[1];
  return printed && printed[0]!.toLowerCase() === desired[0] ? desired : null;
}

export function computeDeterministicLabStatus(
  test: ExtractedLabTest,
  sex: 'male' | 'female' | null = null
): {
  status: LabStatus;
  reference_range: string;
  lower_reference_value: number | null;
  upper_reference_value: number | null;
  needsReview: boolean;
  reviewReason: string | null;
} {
  const hasLowConfidence = test.confidence < CONFIDENCE_THRESHOLD;
  const rawRange = test.reference_range?.trim() || '';
  const hasRange = Boolean(rawRange && !/not\s*provided|unavailable|n\/a/i.test(rawRange));

  const valueText =
    test.value_text?.trim() ||
    (test.value !== null && Number.isFinite(test.value) ? String(test.value) : null);

  if (!valueText) {
    return {
      status: 'NEEDS_REVIEW',
      reference_range: hasRange ? rawRange : 'Reference range not provided',
      lower_reference_value: null,
      upper_reference_value: null,
      needsReview: true,
      reviewReason: 'No readable measurement value was extracted.',
    };
  }

  const calc = calculateStatus({
    value_text: valueText,
    unit: test.unit,
    reference_range: hasRange ? rawRange : null,
    printed_flag: test.printed_flag ?? null,
    sex,
  });

  // Fallback to explicit numeric bounds supplied on manually confirmed edits when range string was simple
  const lower =
    calc.lower !== null
      ? calc.lower
      : test.lower_reference_value !== null && Number.isFinite(test.lower_reference_value)
        ? test.lower_reference_value
        : null;
  const upper =
    calc.upper !== null
      ? calc.upper
      : test.upper_reference_value !== null && Number.isFinite(test.upper_reference_value)
        ? test.upper_reference_value
        : null;

  if (lower !== null && upper !== null && lower > upper) {
    return {
      status: 'NEEDS_REVIEW',
      reference_range: hasRange ? rawRange : 'Reference range not provided',
      lower_reference_value: null,
      upper_reference_value: null,
      needsReview: true,
      reviewReason: 'Printed reference bounds appear inverted.',
    };
  }

  if (hasLowConfidence && hasRange) {
    return {
      status: 'NEEDS_REVIEW',
      reference_range: rawRange,
      lower_reference_value: lower,
      upper_reference_value: upper,
      needsReview: true,
      reviewReason: 'Low reading confidence — please confirm against your report.',
    };
  }

  if (!hasRange && calc.status === 'UNKNOWN') {
    return {
      status: 'UNKNOWN',
      reference_range: 'Reference range not provided',
      lower_reference_value: null,
      upper_reference_value: null,
      needsReview: hasLowConfidence,
      reviewReason: hasLowConfidence ? 'Low reading confidence.' : null,
    };
  }

  return {
    status: calc.status,
    reference_range: hasRange ? rawRange : 'Reference range not provided',
    lower_reference_value: lower,
    upper_reference_value: upper,
    needsReview: calc.status === 'NEEDS_REVIEW' || hasLowConfidence,
    reviewReason: calc.reason,
  };
}

export function validateLabExtraction(
  extraction: LabExtractionResult,
  options: { sourceText?: string; ocrConfidence?: number; uncertainWords?: string[] } = {}
): LabExtractionResult {
  let requiresReview = extraction.requires_manual_review;
  const missingSet = new Set(extraction.missing_information);
  const source = options.sourceText?.trim() || '';
  const hasRealSource = source.length >= 20 && !source.startsWith('Document contains scanned');
  const sex = hasRealSource ? printedSex(extraction.patient_details?.sex, source) : null;
  const uncertainDigits = (options.uncertainWords ?? []).filter((w) => /\d/.test(w));

  const verifiedTests = extraction.tests.flatMap((test) => {
    // Discard hallucinated test rows whose name does not exist in source text when source text is available
    if (hasRealSource && !appearsIn(test.test_name, source) && wordOverlap(test.test_name, source) < 0.6) {
      return [];
    }

    const problems: string[] = [];
    const valueText =
      test.value_text?.trim() ||
      (test.value !== null && Number.isFinite(test.value) ? String(test.value) : null);

    let verifiedRange = test.reference_range?.trim() || null;
    if (hasRealSource && verifiedRange && !/not\s*provided|unavailable|n\/a/i.test(verifiedRange)) {
      if (!appearsIn(verifiedRange, source)) {
        verifiedRange = null;
        problems.push('The reference range could not be matched to the document.');
      } else if (/\d/.test(verifiedRange) && rowMismatch(test.test_name, verifiedRange, source)) {
        problems.push('The reference range may belong to a different row.');
      }
    }

    if (hasRealSource && valueText) {
      if (!appearsIn(valueText, source)) {
        problems.push('The measured value could not be matched to the document.');
      } else if (/\d/.test(valueText) && rowMismatch(test.test_name, valueText, source)) {
        problems.push('The measured value may belong to a different row.');
      }
    }

    if (
      hasRealSource &&
      uncertainDigits.length > 0 &&
      source
        .split('\n')
        .some(
          (l) =>
            normalise(l).includes(normalise(test.test_name)) &&
            l.split(/\s+/).some((w) => uncertainDigits.includes(w))
        )
    ) {
      problems.push('A number in this row had low OCR clarity.');
    }

    const effectiveConfidence = Math.min(test.confidence, options.ocrConfidence ?? 1);
    const computed = computeDeterministicLabStatus(
      {
        ...test,
        value_text: valueText,
        reference_range: verifiedRange,
        confidence: effectiveConfidence,
      },
      sex
    );

    const hasSourceProblem = problems.length > 0;
    const finalStatus: LabStatus = hasSourceProblem ? 'NEEDS_REVIEW' : computed.status;
    if (computed.needsReview || hasSourceProblem) {
      requiresReview = true;
    }
    if (computed.reference_range === 'Reference range not provided') {
      missingSet.add(`Reference range not provided for ${test.test_name}`);
    }
    if (!test.unit) {
      missingSet.add(`Unit missing for ${test.test_name}`);
    }

    return [
      {
        ...test,
        value_text: valueText,
        confidence: effectiveConfidence,
        reference_range: computed.reference_range,
        lower_reference_value: computed.lower_reference_value,
        upper_reference_value: computed.upper_reference_value,
        status: finalStatus,
        review_reason: problems.join(' ') || computed.reviewReason || test.review_reason || null,
      },
    ];
  });

  if (verifiedTests.length === 0) {
    requiresReview = true;
    missingSet.add('No readable laboratory test rows could be confirmed.');
  }

  return {
    ...extraction,
    tests: verifiedTests,
    requires_manual_review: requiresReview,
    missing_information: Array.from(missingSet),
  };
}

/** Filters AI-generated lab explanation text against diagnostic claims and invented measurements. */
export function sanitizeLabExplanation(
  explanation: LabExplanationResult,
  verifiedExtraction: LabExtractionResult
): LabExplanationResult {
  const facts = JSON.stringify(
    verifiedExtraction.tests.map((t) => ({
      test_name: t.test_name,
      value: t.value_text ?? t.value,
      unit: t.unit,
      reference_range: t.reference_range,
      status: t.status,
    }))
  );

  return {
    summary: makeSafe(
      explanation.summary,
      facts,
      'This report contains laboratory test measurements compared against the printed ranges.'
    ),
    results: explanation.results.map((item) => ({
      ...item,
      simple_explanation: makeSafe(
        item.simple_explanation,
        facts,
        'Ask your doctor to explain what this measurement means for your health.'
      ),
      important_note: makeSafe(
        item.important_note,
        facts,
        'Discuss this result with a qualified healthcare professional.'
      ),
    })),
    overall_note: makeSafe(explanation.overall_note, facts, SAFETY_DISCLAIMER_TEXT),
  };
}

function groundedPassage(passage: string | null | undefined, source: string): string | null {
  const text = passage?.trim();
  if (!text) return null;
  if (!source) return text;
  if (appearsIn(text, source)) return text;
  const known = new Set(numbersIn(source));
  return wordOverlap(text, source) >= 0.92 && numbersIn(text).every((n) => known.has(n)) ? text : null;
}

export function validateImagingAnalysis(
  imaging: ImagingExtractionResult,
  rawTextLength: number,
  sourceText?: string
): ImagingExtractionResult {
  const hasCriticalMention =
    /\b(critical|urgent|emergent|immediate|stat\b|pneumothorax|hemorrhage|acute\s+stroke)/i.test(
      `${imaging.findings} ${imaging.impression ?? ''} ${imaging.recommendations ?? ''}`
    );

  if (imaging.is_raw_image_without_report || rawTextLength < 25) {
    return {
      ...imaging,
      is_raw_image_without_report: true,
      needs_manual_review: true,
      findings:
        rawTextLength >= 25
          ? imaging.findings
          : 'No readable written radiology report text was found in the uploaded file.',
      simple_explanation:
        'MediLens currently supports explaining written radiology reports (such as typed X-ray, CT, MRI, or ultrasound reports) and cannot provide an independent medical diagnosis from raw scan images. Please upload the written radiologist report or consult your radiologist or physician.',
      review_reason: 'Written radiology report text is missing or incomplete.',
    };
  }

  const source = sourceText?.trim() || '';
  const safeFindings = source ? groundedPassage(imaging.findings, source) || imaging.findings : imaging.findings;
  const safeImpression = source ? groundedPassage(imaging.impression, source) : imaging.impression;
  const safeRecommendations = source
    ? groundedPassage(imaging.recommendations, source)
    : imaging.recommendations;

  const facts = JSON.stringify({
    imaging_type: imaging.imaging_type,
    findings: safeFindings,
    impression: safeImpression,
    recommendations: safeRecommendations,
  });

  let explanation = makeSafe(
    imaging.simple_explanation,
    facts,
    'This is a written radiology report. Please review the findings above with your ordering doctor.'
  );
  if (
    hasCriticalMention &&
    !/contact|promptly|healthcare\s+professional|medical\s+facility/i.test(explanation)
  ) {
    explanation = `${explanation}\n\nNote: Your report mentions an urgent or critical wording from the radiologist. Please contact your ordering physician or healthcare facility promptly to review these findings.`;
  }

  const filteredTerms = source
    ? imaging.medical_terms.filter(
        (t) => appearsIn(t.term, source) || wordOverlap(t.term, source) >= 0.8
      )
    : imaging.medical_terms;

  const groundingMismatch = Boolean(
    source &&
      ((imaging.impression && !safeImpression) || (imaging.recommendations && !safeRecommendations))
  );

  return {
    ...imaging,
    findings: safeFindings,
    impression: safeImpression,
    recommendations: safeRecommendations,
    medical_terms: filteredTerms.map((t) => ({
      term: t.term,
      simple_meaning: makeSafe(t.simple_meaning, facts, 'Ask your doctor to explain this medical term.'),
    })),
    simple_explanation: explanation,
    needs_manual_review:
      imaging.needs_manual_review || imaging.confidence < CONFIDENCE_THRESHOLD || groundingMismatch,
    review_reason: groundingMismatch
      ? 'Part of the extracted text could not be matched verbatim to the report; please verify against your original printout.'
      : imaging.review_reason ?? null,
  };
}

export function validateMedicineAnalysis(
  medicine: MedicineExtractionResult,
  options: {
    sourceText?: string;
    docType?: 'PRESCRIPTION' | 'MEDICINE_PACKAGING';
    referenceText?: string;
    referenceSource?: string;
  } = {}
): MedicineExtractionResult {
  const source = options.sourceText?.trim() || '';
  const hasRealSource = source.length >= 15 && !source.startsWith('(Inspect attached');

  const keepGrounded = (val: string | null | undefined): string | null => {
    const clean = val?.trim();
    if (!clean) return null;
    if (!hasRealSource) return clean;
    return appearsIn(clean, source) || wordOverlap(clean, source) === 1 ? clean : null;
  };

  const dropped: string[] = [];
  const checkField = (label: string, val: string | null | undefined) => {
    const kept = keepGrounded(val);
    if (val?.trim() && !kept) dropped.push(label);
    return kept;
  };

  const medicineName = checkField('name', medicine.medicine_name) ?? medicine.medicine_name;
  const genericName = checkField('generic name', medicine.generic_name);
  const activeIngredient = checkField('active ingredient', medicine.active_ingredient) ?? genericName;
  const strength = checkField('strength', medicine.strength);
  const manufacturer = checkField('manufacturer', medicine.manufacturer);
  const rawExpiry = checkField('expiry', medicine.expiry_text ?? medicine.expiry_date);

  // Prescription directions must match verbatim; packaging must never fabricate prescription instructions
  let prescribedInstructions: string | null = null;
  const warnings = new Set(medicine.warnings);
  if (options.docType === 'PRESCRIPTION' && medicine.prescription_instructions?.trim()) {
    const dir = medicine.prescription_instructions.trim();
    if (!hasRealSource || appearsIn(dir, source)) {
      prescribedInstructions = dir;
    } else {
      warnings.add('The written dosage directions could not be confirmed verbatim; read them directly from your prescription.');
    }
  }

  warnings.add(
    'Confirm the medicine name, strength, active ingredient, and instructions with a licensed pharmacist or doctor before taking any medication.'
  );

  let verificationStatus = medicine.verification_status;
  let needsReview = medicine.needs_manual_review || dropped.length > 0;

  if (options.referenceSource && activeIngredient) {
    verificationStatus = 'REFERENCE_MATCHED';
  } else if (medicine.identification_confidence < 0.85 || !activeIngredient) {
    verificationStatus =
      medicine.identification_confidence < 0.65 ? 'NEEDS_MANUAL_CONFIRMATION' : 'UNVERIFIED';
    needsReview = true;
  } else if (verificationStatus === 'VERIFIED') {
    verificationStatus = 'UNVERIFIED';
    warnings.add(
      'Details were extracted from the uploaded image/text and have not been cross-checked against an external pharmacy database.'
    );
  }

  // Strictly validate expiry date into YYYY-MM-DD (supporting "08/2028", "FEB.2028", "2028-10-31")
  const candidateDate = medicine.expiry_date || rawExpiry;
  const safeExpiry =
    candidateDate && /^\d{4}-\d{2}-\d{2}$/.test(candidateDate)
      ? candidateDate
      : parseExpiry(candidateDate);

  const facts = JSON.stringify({
    medicine_name: medicineName,
    active_ingredient: activeIngredient,
    strength,
    dosage_form: medicine.dosage_form,
  }) + ` ${options.referenceText ?? ''}`;

  const safeUses = medicine.general_uses
    ? makeSafe(medicine.general_uses, facts, 'Ask a pharmacist what this medicine is generally used for.')
    : null;

  const safeSideEffects = (medicine.common_side_effects ?? [])
    .map((e) => makeSafe(e, facts, ''))
    .filter(Boolean);

  const safeWarnings = Array.from(warnings)
    .map((w) => makeSafe(w, facts, ''))
    .filter(Boolean);

  return {
    ...medicine,
    medicine_name: medicineName,
    generic_name: genericName,
    active_ingredient: activeIngredient,
    strength,
    manufacturer,
    expiry_text: rawExpiry ?? medicine.expiry_text ?? null,
    expiry_date: safeExpiry,
    general_uses: safeUses,
    common_side_effects: safeSideEffects,
    prescription_instructions: prescribedInstructions,
    verification_status: verificationStatus,
    reference_source: options.referenceSource ?? medicine.reference_source ?? null,
    needs_manual_review: needsReview,
    review_reason:
      dropped.length > 0
        ? `Could not confirm on the document: ${dropped.join(', ')}. Please verify against the original pack.`
        : medicine.review_reason ?? null,
    warnings: safeWarnings,
  };
}

export function sanitizeDoctorQuestions(questions: string[], contextJson: string): string[] {
  const safe = questions.filter((q) => !isUnsafe(q, contextJson));
  return safe.length > 0
    ? safe
    : [
        'What do these results mean in the context of my overall health?',
        'Do I need any follow-up tests or evaluation?',
        'Are there any precautions I should keep in mind?',
      ];
}

export function ensureSafetyNotice(text: string): string {
  if (!text) return SAFETY_DISCLAIMER_TEXT;
  if (text.toLowerCase().includes('not a medical diagnosis')) {
    return text;
  }
  return `${text}\n\n${SAFETY_DISCLAIMER_TEXT}`;
}
