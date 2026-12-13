import type { ScoreComponentName } from './api';
import type { Destination } from './destinations';

// Placeholder list until the dataset is chosen (ER-MODEL open points).
export const AMENITIES = [
  { code: 'balcony', label: 'Balcony' },
  { code: 'lift', label: 'Lift' },
  { code: 'furnished', label: 'Furnished' },
  { code: 'parking', label: 'Parking' },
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

export function toForm(p: Preferences): PreferencesForm {
  return {
    budget: p.budgetCents === null ? '' : String(p.budgetCents / 100),
    targetSize: p.targetSizeM2 === null ? '' : String(p.targetSizeM2),
    destination: p.destination,
    amenities: p.amenities,
    weights: p.weights,
  };
}

export function validatePreferences(
  form: PreferencesForm,
):
  | { ok: true; value: Preferences }
  | { ok: false; errors: Partial<Record<'budget' | 'targetSize', string>> } {
  const errors: Partial<Record<'budget' | 'targetSize', string>> = {};
  const budget = form.budget.trim();
  const size = form.targetSize.trim().replace(',', '.');

  let budgetCents: number | null = null;
  if (budget !== '') {
    const eur = Number(budget);
    if (!/^\d+$/.test(budget) || eur <= 0 || eur > MAX_BUDGET_EUR) {
      errors.budget = `Enter whole euros from 1 to ${MAX_BUDGET_EUR}.`;
    } else {
      budgetCents = eur * 100;
    }
  }

  let targetSizeM2: number | null = null;
  if (size !== '') {
    const m2 = Number(size);
    if (!/^\d+(\.\d+)?$/.test(size) || m2 <= 0 || m2 > MAX_SIZE_M2) {
      errors.targetSize = `Enter a size above 0 and up to ${MAX_SIZE_M2} m².`;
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
