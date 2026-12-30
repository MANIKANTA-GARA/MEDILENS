import { env } from '../../config/env.js';
import { log } from '../../utils/logger.js';
import { normalise } from '../../utils/text.js';

export interface MedicineReference {
  source: string;
  text: string;
}

export interface MedicineReferenceSource {
  lookup(activeIngredient: string): Promise<MedicineReference | null>;
}

/** Common international active ingredient names mapped to US openFDA generic names. */
const US_NAMES: Record<string, string> = {
  paracetamol: 'acetaminophen',
  salbutamol: 'albuterol',
  adrenaline: 'epinephrine',
  frusemide: 'furosemide',
  amoxycillin: 'amoxicillin',
  glibenclamide: 'glyburide',
  lignocaine: 'lidocaine',
  rifampicin: 'rifampin',
  ciclosporin: 'cyclosporine',
  aciclovir: 'acyclovir',
};

const SALTS =
  /\b(hydrochloride|hcl|sodium|potassium|calcium|magnesium|maleate|besylate|besilate|tartrate|succinate|phosphate|sulphate|sulfate|citrate|mesylate|trihydrate|dihydrate|monohydrate|anhydrous|acid|i\.?p\.?|b\.?p\.?|u\.?s\.?p\.?|ph\.? ?eur)\b\.?/g;

export function ingredientNames(raw: string): string[] {
  return normalise(raw)
    .split(/\s*(?:\+|&|,|\/| and )\s*/)
    .map((p) =>
      p
        .replace(/\d[\d.,]*\s*(mg|mcg|g|ml|iu|%)?/g, ' ')
        .replace(SALTS, ' ')
        .replace(/[^a-z\s-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
    )
    .filter(Boolean)
    .map((n) => US_NAMES[n] ?? n)
    .sort();
}

interface OpenFdaLabel {
  openfda?: { generic_name?: string[]; substance_name?: string[] };
  [section: string]: unknown;
}

/** Queries openFDA drug labels using strictly the extracted active ingredient name. */
export class OpenFdaReference implements MedicineReferenceSource {
  constructor(private readonly baseUrl: string) {}

  async lookup(activeIngredient: string): Promise<MedicineReference | null> {
    const names = ingredientNames(activeIngredient);
    if (!names.length || names.length > 4 || names.some((n) => n.length < 4)) return null;

    const search = names.map((n) => `openfda.generic_name:"${n}"`).join(' AND ');
    try {
      const response = await fetch(
        `${this.baseUrl}/drug/label.json?${new URLSearchParams({ search, limit: '10' })}`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!response.ok) {
        if (response.status !== 404) {
          log.warn('medicine_reference_failed', { status: response.status });
        }
        return null;
      }

      const body = (await response.json()) as { results?: OpenFdaLabel[] };
      const match = body.results?.find((label) =>
        label.openfda?.generic_name?.some((g) => {
          const found = ingredientNames(g);
          return found.length === names.length && found.every((n, i) => n === names[i]);
        })
      );
      if (!match) return null;

      const section = (key: string, max: number) => {
        const value = match[key];
        return Array.isArray(value) && typeof value[0] === 'string'
          ? `${key}: ${value[0].slice(0, max)}`
          : null;
      };

      const text = [
        section('indications_and_usage', 2500),
        section('purpose', 500),
        section('adverse_reactions', 3000),
        section('boxed_warning', 2000),
        section('warnings', 3000),
        section('warnings_and_cautions', 3000),
        section('storage_and_handling', 800),
      ]
        .filter(Boolean)
        .join('\n\n');

      return text.length > 80 ? { source: 'openFDA drug labels (US)', text } : null;
    } catch {
      log.warn('medicine_reference_failed', { status: 0 });
      return null;
    }
  }
}

export function createMedicineReference(): MedicineReferenceSource {
  return env.MEDICINE_REFERENCE === 'openfda'
    ? new OpenFdaReference(env.MEDICINE_REFERENCE_URL)
    : { lookup: async () => null };
}
