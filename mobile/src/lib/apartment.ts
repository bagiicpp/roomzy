import Storage from 'expo-sqlite/kv-store';

import type { Apartment } from './api';
import { MAX_BUDGET_EUR, MAX_SIZE_M2, type AmenityCode } from './preferences';

export type PickedLocation = { label: string; latitude: number; longitude: number };

/** What the student typed or picked, before validation. */
export type ApartmentForm = {
  location: PickedLocation | null;
  askingRent: string;
  sizeM2: string;
  rooms: number;
  floor: number | null;
  buildingFloors: number | null;
  yearBuilt: string;
  /** true = has it, false = does not, missing = not sure. */
  amenities: Partial<Record<AmenityCode, boolean>>;
};

export const EMPTY_FORM: ApartmentForm = {
  location: null,
  askingRent: '',
  sizeM2: '',
  rooms: 2,
  floor: null,
  buildingFloors: null,
  yearBuilt: '',
  amenities: {},
};

export type ApartmentErrors = Partial<
  Record<'location' | 'askingRent' | 'sizeM2' | 'floor' | 'yearBuilt', string>
>;

export const MIN_YEAR_BUILT = 1800;

export function validateApartment(
  form: ApartmentForm,
  currentYear = new Date().getFullYear(),
): { ok: true; value: Apartment } | { ok: false; errors: ApartmentErrors } {
  const errors: ApartmentErrors = {};
  const rent = form.askingRent.trim();
  const size = form.sizeM2.trim().replace(',', '.');
  const year = form.yearBuilt.trim();

  if (!form.location) errors.location = 'Search for an address and place the pin.';

  if (!/^\d+$/.test(rent) || Number(rent) <= 0 || Number(rent) > MAX_BUDGET_EUR) {
    errors.askingRent = `Enter whole euros from 1 to ${MAX_BUDGET_EUR}.`;
  }
  if (!/^\d+(\.\d+)?$/.test(size) || Number(size) <= 0 || Number(size) > MAX_SIZE_M2) {
    errors.sizeM2 = `Enter a size above 0 and up to ${MAX_SIZE_M2} m².`;
  }
  if (form.floor !== null && form.buildingFloors !== null && form.floor > form.buildingFloors) {
    errors.floor = 'The floor cannot be above the building floors.';
  }
  if (year !== '' && (!/^\d{4}$/.test(year) || Number(year) < MIN_YEAR_BUILT || Number(year) > currentYear)) {
    errors.yearBuilt = `Enter a year from ${MIN_YEAR_BUILT} to ${currentYear}.`;
  }

  if (Object.keys(errors).length > 0 || !form.location) return { ok: false, errors };
  return {
    ok: true,
    value: {
      latitude: form.location.latitude,
      longitude: form.location.longitude,
      sizeM2: Number(size),
      rooms: form.rooms,
      floor: form.floor,
      buildingFloors: form.buildingFloors,
      yearBuilt: year === '' ? null : Number(year),
      askingRentCents: Number(rent) * 100,
      amenities: form.amenities,
    },
  };
}

// Mirrors covered_city in backend/inference.py, the source of truth: within
// COVERAGE_RADIUS_KM of a city centre (CITY_CENTRES in ml/poland.py).
const COVERAGE_RADIUS_KM = 10;
const CITY_CENTRES = {
  Maribor: [46.557458, 15.644248],
  Ljubljana: [46.051366, 14.505633],
} as const;

export function coveredCity(latitude: number, longitude: number): string | null {
  const rad = Math.PI / 180;
  for (const [city, [lat, lon]] of Object.entries(CITY_CENTRES)) {
    const a =
      Math.sin(((lat - latitude) * rad) / 2) ** 2 +
      Math.cos(latitude * rad) * Math.cos(lat * rad) * Math.sin(((lon - longitude) * rad) / 2) ** 2;
    if (6371 * 2 * Math.asin(Math.sqrt(a)) <= COVERAGE_RADIUS_KM) return city;
  }
  return null;
}

const DRAFT_KEY = 'apartment-draft';

export async function loadDraft(): Promise<ApartmentForm> {
  try {
    const raw = await Storage.getItemAsync(DRAFT_KEY);
    return raw ? { ...EMPTY_FORM, ...JSON.parse(raw) } : EMPTY_FORM;
  } catch {
    return EMPTY_FORM; // an unreadable draft is not worth blocking the form
  }
}

export function saveDraft(form: ApartmentForm): Promise<void> {
  return Storage.setItemAsync(DRAFT_KEY, JSON.stringify(form));
}
