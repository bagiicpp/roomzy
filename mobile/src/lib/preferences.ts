import type { ScoreComponentName } from './api';
import type { I18n, Message } from './i18n';
import type { Destination } from './destinations';

// Placeholder list until the dataset is chosen (ER-MODEL open points).
export const AMENITIES = [
  { code: 'balcony' },
  { code: 'lift' },
  { code: 'furnished' },
  { code: 'parking' },
] as const;
export type AmenityCode = (typeof AMENITIES)[number]['code'];

/** Every field may stay unset (null), never 0. Money in integer EUR cents. */
export type Preferences = {
  budgetCents: number | null;
  targetSizeM2: number | null;
  destination: Destination | null;
  amenities: AmenityCode[];
  /** Relative importance of each score component, 0-100; 0 is a valid choice. */
  weights: Record<ScoreComponentName, number>;
};

/** What the student typed, before validation. */
export type PreferencesForm = {
  budget: string;
  targetSize: string;
  destination: Destination | null;
  amenities: AmenityCode[];
  weights: Record<ScoreComponentName, number>;
};

/** The v1 weights (backend/scoring.py). */
export const DEFAULT_WEIGHTS: Record<ScoreComponentName, number> = {
  affordability: 30,
  location: 30,
  size: 20,
  amenities: 20,
};

export const MAX_BUDGET_EUR = 10_000;
export const MAX_SIZE_M2 = 500;

/** Whether two profiles mean the same; the order of amenities does not matter. */
export function samePreferences(a: Preferences, b: Preferences): boolean {
  return (
    a.budgetCents === b.budgetCents &&
    a.targetSizeM2 === b.targetSizeM2 &&
    a.destination?.label === b.destination?.label &&
    a.destination?.latitude === b.destination?.latitude &&
    a.destination?.longitude === b.destination?.longitude &&
    a.amenities.length === b.amenities.length &&
    a.amenities.every((code) => b.amenities.includes(code)) &&
    (Object.keys(DEFAULT_WEIGHTS) as ScoreComponentName[]).every((name) => a.weights[name] === b.weights[name])
  );
}

export function toForm(p: Preferences, decimal: I18n['decimal']): PreferencesForm {
  return {
    budget: p.budgetCents === null ? '' : String(p.budgetCents / 100),
    targetSize: p.targetSizeM2 === null ? '' : decimal(p.targetSizeM2),
    destination: p.destination,
    amenities: p.amenities,
    weights: p.weights,
  };
}

export function validatePreferences(
  form: PreferencesForm,
):
  | { ok: true; value: Preferences }
  | { ok: false; errors: Partial<Record<'budget' | 'targetSize', Message>> } {
  const errors: Partial<Record<'budget' | 'targetSize', Message>> = {};
  const budget = form.budget.trim();
  const size = form.targetSize.trim().replace(',', '.');

  let budgetCents: number | null = null;
  if (budget !== '') {
    const eur = Number(budget);
    if (!/^\d+$/.test(budget) || eur <= 0 || eur > MAX_BUDGET_EUR) {
      errors.budget = ['validation.wholeEuros', { max: MAX_BUDGET_EUR }];
    } else {
      budgetCents = eur * 100;
    }
  }

  let targetSizeM2: number | null = null;
  if (size !== '') {
    const m2 = Number(size);
    if (!/^\d+(\.\d+)?$/.test(size) || m2 <= 0 || m2 > MAX_SIZE_M2) {
      errors.targetSize = ['validation.size', { max: MAX_SIZE_M2 }];
    } else {
      targetSizeM2 = m2;
    }
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      budgetCents,
      targetSizeM2,
      destination: form.destination,
      amenities: form.amenities,
      weights: form.weights,
    },
  };
}
