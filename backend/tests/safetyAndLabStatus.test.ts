import { describe, expect, it } from 'vitest';
import { calculateStatus, parseNumber, parseReferenceRange, sameUnit, selectRangeForSex } from '../src/utils/labStatus.js';
import { asksForMedicalDecision, inventedMeasurements, makeSafe, unsafeSentences } from '../src/utils/safety.js';
import { appearsIn, asciiDigits, findUrgentNotice, numbersIn } from '../src/utils/text.js';
import { parseExpiry } from '../src/utils/dates.js';
import { ingredientNames } from '../src/services/medicine/reference.js';
import { numbersMatch } from '../src/services/translation/translate.js';
import { sanitizeFilename } from '../src/services/document/fileSecurity.js';
import { keywordScores } from '../src/services/document/documentPipeline.js';
import { fence } from '../src/prompts/systemPrompts.js';

const calc = (
  value_text: string | null,
  reference_range: string | null,
  extra: { unit?: string; flag?: string; sex?: 'male' | 'female' } = {}
) =>
  calculateStatus({
    value_text,
    reference_range,
    unit: extra.unit ?? null,
    printed_flag: extra.flag ?? null,
    sex: extra.sex ?? null,
  }).status;

describe('Unified clinical safety, labStatus & grounding engine', () => {
  it('parses numbers safely and rejects leading-zero OCR artifacts like 04', () => {
    expect(parseNumber('10.5')).toBe(10.5);
    expect(parseNumber('2,45,000')).toBe(245000);
    expect(parseNumber('0.4')).toBe(0.4);
    expect(parseNumber('04')).toBeNull();
    expect(parseNumber('10,5')).toBeNull();
  });

  it('handles strict bounds, multi-tier refusal, unit mismatches, sex ranges, and flag conflicts', () => {
    expect(calc('10.5', '12-16 g/dL', { unit: 'g/dL' })).toBe('LOW');
    expect(calc('130', '<130')).toBe('HIGH');
    expect(calc('130', '≤130')).toBe('NORMAL');
    expect(calc('6.0', 'Normal <5.7, Prediabetes 5.7-6.4')).toBe('UNKNOWN');
    expect(calc('13', 'M: 13-17, F: 12-15')).toBe('UNKNOWN');
    expect(calc('12.5', 'M: 13-17, F: 12-15', { sex: 'male' })).toBe('LOW');
    expect(calc('105', '12-16 g/dL', { unit: 'g/L' })).toBe('NEEDS_REVIEW');
    expect(calc('14', '12-16', { flag: 'H' })).toBe('NEEDS_REVIEW');
    expect(calc('<0.5', '< 5')).toBe('NORMAL');
    expect(calc('Negative', 'Negative')).toBe('NORMAL');
    expect(sameUnit('µIU/mL', 'uIU/ml')).toBe(true);
    expect(parseReferenceRange('0.4 to 4.2 uIU/mL')).toMatchObject({ lower: 0.4, upper: 4.2 });
    expect(selectRangeForSex('M: 13 - 17, F: 12 - 15', 'female')).toBe('12 - 15');
  });

  it('blocks diagnostic claims and invented measurements in AI explanations', () => {
    expect(unsafeSentences('You have diabetes.')).toHaveLength(1);
    expect(unsafeSentences('You should stop taking your medicine.')).toHaveLength(1);
    expect(unsafeSentences('Hemoglobin carries oxygen.')).toHaveLength(0);
    expect(inventedMeasurements('The usual level is 13.5 g/dL.', '10.5 g/dL')).toEqual(['13.5']);
    expect(makeSafe('Iron helps blood. You have anemia.', '', 'fallback')).toBe('Iron helps blood.');
    expect(asksForMedicalDecision('Do I have anemia?')).toBe(true);
    expect(asksForMedicalDecision('What does hemoglobin mean?')).toBe(false);
  });

  it('verifies numbers across scripts and detects verbatim urgent wording accurately', () => {
    expect(asciiDigits('హిమోగ్లోబిన్ ౧౦.౫')).toBe('హిమోగ్లోబిన్ 10.5');
    expect(numbersIn('मान १०.५')).toEqual(['10.5']);
    expect(numbersMatch('Value 10.5 of 12-16', 'मान १०.५, 12-16')).toBe(true);
    expect(numbersMatch('Value 10.5', 'मान 105')).toBe(false);
    expect(appearsIn('10.5', 'Hb 10.5 g/dL')).toBe(true);
    expect(appearsIn('10', 'Hb 10.5 g/dL')).toBe(false);
    expect(findUrgentNotice('Potassium 6.9\nCRITICAL VALUE - physician informed.')).toContain('CRITICAL VALUE');
    expect(findUrgentNotice('No urgent finding. Call 24x7 emergency helpline.')).toBeNull();
  });

  it('parses medicine expiry dates strictly and normalizes active ingredients for reference lookup', () => {
    expect(parseExpiry('EXP: 08/2028')).toBe('2028-08-31');
    expect(parseExpiry('Exp. FEB.2028')).toBe('2028-02-29');
    expect(parseExpiry('05/06/2027')).toBeNull();
    expect(ingredientNames('Paracetamol IP 500 mg')).toEqual(['acetaminophen']);
    expect(ingredientNames('Amoxycillin Trihydrate + Clavulanate Potassium')).toEqual([
      'amoxicillin',
      'clavulanate',
    ]);
  });

  it('sanitizes filenames, scores document categories, and creates non-repeating prompt fences', () => {
    expect(sanitizeFilename('../../etc/passwd.pdf')).toBe('passwd.pdf');
    const scores = keywordScores('Impression: no fracture. Findings: X-ray two views. Radiologist');
    expect(scores.IMAGING_REPORT).toBeGreaterThan(scores.LAB_REPORT);
    expect(fence('SOURCE', 'x')).not.toBe(fence('SOURCE', 'x'));
  });
});
