import Storage from 'expo-sqlite/kv-store';

import type { Apartment, ListingPictureValues } from './api';
import type { Message } from './i18n';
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
  /** What is typed in the address search. */
  addressSearch: string;
  /** Rooms start at a number, so whether it was chosen (or read) is kept apart. */
  roomsSet: boolean;
  /** Fields filled from a listing picture and not edited since. */
  fromPicture: PictureField[];
  /** The listing says its rent includes utilities; only meant while 'askingRent' is in fromPicture. */
  utilitiesIncluded: boolean;
};

export type PictureField =
  | 'address'
  | 'askingRent'
  | 'sizeM2'
  | 'rooms'
  | 'floor'
  | 'buildingFloors'
  | 'yearBuilt'
  | AmenityCode;

export const EMPTY_FORM: ApartmentForm = {
  location: null,
  askingRent: '',
  sizeM2: '',
  rooms: 2,
  floor: null,
  buildingFloors: null,
  yearBuilt: '',
  amenities: {},
  addressSearch: '',
  roomsSet: false,
  fromPicture: [],
  utilitiesIncluded: false,
};

export type ApartmentErrors = Partial<
  Record<'location' | 'askingRent' | 'sizeM2' | 'floor' | 'yearBuilt', Message>
>;

export const MIN_YEAR_BUILT = 1800;

// The ranges of the steppers on the form.
export const ROOMS = { min: 1, max: 10, step: 0.5 };
export const FLOOR = { min: 0, max: 50 };
export const BUILDING_FLOORS = { min: 1, max: 50 };

/** A change made by the student: what it touches is no longer "from the picture". */
export function editForm(form: ApartmentForm, patch: Partial<ApartmentForm>): ApartmentForm {
  const edited = (field: PictureField) => {
    if (field === 'address') return 'location' in patch || 'addressSearch' in patch;
    if (field === 'balcony' || field === 'lift' || field === 'furnished' || field === 'parking') {
      return patch.amenities !== undefined && patch.amenities[field] !== form.amenities[field];
    }
    return field in patch;
  };
  return {
    ...form,
    ...patch,
    roomsSet: form.roomsSet || 'rooms' in patch,
    fromPicture: form.fromPicture.filter((field) => !edited(field)),
  };
}

/**
 * Puts values read from a listing picture into the empty fields. A value that does not fit the form is left out.
 * `formatNumber` writes the size in the app's language.
 */
export function mergePicture(
  form: ApartmentForm,
  read: ListingPictureValues,
  formatNumber: (value: number) => string,
  currentYear = new Date().getFullYear(),
): { form: ApartmentForm; filled: PictureField[] } {
  const next: ApartmentForm = { ...form, amenities: { ...form.amenities } };
  const filled: PictureField[] = [];
  const within = (value: number | null, min: number, max: number): value is number =>
    value !== null && value >= min && value <= max;

  const address = read.addressText?.trim();
  if (address && !form.location && !form.addressSearch.trim()) {
    next.addressSearch = address;
    filled.push('address');
  }

  const euros = read.askingRentCents === null ? null : Math.round(read.askingRentCents / 100);
  if (!form.askingRent.trim() && within(euros, 1, MAX_BUDGET_EUR)) {
    next.askingRent = String(euros);
    next.utilitiesIncluded = read.utilitiesIncluded === true;
    filled.push('askingRent');
  }

  const size = read.sizeM2;
  if (!form.sizeM2.trim() && size !== null && size > 0 && size <= MAX_SIZE_M2) {
    next.sizeM2 = formatNumber(size);
    filled.push('sizeM2');
  }

  // A draft from before roomsSet has another number only if the student chose it.
  const roomsEmpty = !form.roomsSet && form.rooms === EMPTY_FORM.rooms;
  if (roomsEmpty && within(read.rooms, ROOMS.min, ROOMS.max) && Number.isInteger(read.rooms / ROOMS.step)) {
    next.rooms = read.rooms;
    next.roomsSet = true;
    filled.push('rooms');
  }

  let floor = form.floor === null && within(read.floor, FLOOR.min, FLOOR.max) ? read.floor : null;
  let floors =
    form.buildingFloors === null && within(read.buildingFloors, BUILDING_FLOORS.min, BUILDING_FLOORS.max)
      ? read.buildingFloors
      : null;
  // A floor above the building: the new value is left out, both if both are new.
  const top = floors ?? form.buildingFloors;
  const bottom = floor ?? form.floor;
  if (top !== null && bottom !== null && bottom > top) floor = floors = null;
  if (floor !== null) {
    next.floor = floor;
    filled.push('floor');
  }
  if (floors !== null) {
    next.buildingFloors = floors;
    filled.push('buildingFloors');
  }

  if (!form.yearBuilt.trim() && within(read.yearBuilt, MIN_YEAR_BUILT, currentYear)) {
    next.yearBuilt = String(read.yearBuilt);
    filled.push('yearBuilt');
  }

  for (const [code, has] of Object.entries(read.amenities) as [AmenityCode, boolean][]) {
    if (form.amenities[code] === undefined) {
      next.amenities[code] = has;
      filled.push(code);
    }
  }

  next.fromPicture = [...new Set([...form.fromPicture, ...filled])];
  return { form: next, filled };
}

export function validateApartment(
  form: ApartmentForm,
  currentYear = new Date().getFullYear(),
): { ok: true; value: Apartment } | { ok: false; errors: ApartmentErrors } {
  const errors: ApartmentErrors = {};
  const rent = form.askingRent.trim();
  const size = form.sizeM2.trim().replace(',', '.');
  const year = form.yearBuilt.trim();

  if (!form.location) errors.location = ['validation.location'];

  if (!/^\d+$/.test(rent) || Number(rent) <= 0 || Number(rent) > MAX_BUDGET_EUR) {
    errors.askingRent = ['validation.wholeEuros', { max: MAX_BUDGET_EUR }];
  }
  if (!/^\d+(\.\d+)?$/.test(size) || Number(size) <= 0 || Number(size) > MAX_SIZE_M2) {
    errors.sizeM2 = ['validation.size', { max: MAX_SIZE_M2 }];
  }
  if (form.floor !== null && form.buildingFloors !== null && form.floor > form.buildingFloors) {
    errors.floor = ['validation.floor'];
  }
  if (year !== '' && (!/^\d{4}$/.test(year) || Number(year) < MIN_YEAR_BUILT || Number(year) > currentYear)) {
    errors.yearBuilt = ['validation.year', { min: MIN_YEAR_BUILT, max: currentYear }];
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
    if (!raw) return EMPTY_FORM;
    const draft = { ...EMPTY_FORM, ...JSON.parse(raw) };
    // An older draft has no search text; the picked address is what it showed.
    return { ...draft, addressSearch: draft.addressSearch || (draft.location?.label ?? '') };
  } catch {
    return EMPTY_FORM; // an unreadable draft is not worth blocking the form
  }
}

export function saveDraft(form: ApartmentForm): Promise<void> {
  return Storage.setItemAsync(DRAFT_KEY, JSON.stringify(form));
}
