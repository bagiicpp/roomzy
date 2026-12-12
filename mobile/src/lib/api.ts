// API contract with the backend (issue #19, CONTEXT.md decision 3).
// Mirrors backend/schemas.py; changing it needs a PR approved by both.
// Money in integer EUR cents (rent per month, excluding utilities and deposits).
// A missing value is null, never 0.
import type { Destination } from './destinations';
import type { AmenityCode } from './preferences';

export type ScoreComponentName = 'affordability' | 'size' | 'location' | 'amenities';
export type TravelMode = 'walk' | 'bike' | 'transit' | 'car';
export type EstimateUnavailableReason = 'outside_coverage' | 'model_unavailable';
export type ComponentUnavailableReason = 'preference_not_set' | 'data_unavailable';

export type Apartment = {
  latitude: number;
  longitude: number;
  sizeM2: number;
  rooms: number;
  floor?: number | null;
  buildingFloors?: number | null;
  yearBuilt?: number | null;
  askingRentCents?: number | null;
  /** Present (true), absent (false); a code left out is unknown. balcony and lift are model inputs. */
  amenities?: Partial<Record<AmenityCode, boolean>>;
};

/** Same shape as Preferences in preferences.ts; every field optional. */
export type RequestPreferences = {
  budgetCents?: number | null;
  targetSizeM2?: number | null;
  destination?: Destination | null;
  amenities?: AmenityCode[];
};

export type AnalyzeRequest = { apartment: Apartment; preferences?: RequestPreferences };

export type ScoreComponent = {
  name: ScoreComponentName;
  /** 0–10, null when unavailable. */
  value: number | null;
  /** 0–1. */
  weight: number;
  unavailableReason: ComponentUnavailableReason | null;
};

export type Suitability = {
  /** 0–10, null when no component is available. */
  score: number | null;
  components: ScoreComponent[];
};

export type TravelTime = { mode: TravelMode; minutes: number };
export type NearbyService = { category: string; name: string | null; distanceM: number };

export type LocationResults = {
  /** To the preferred destination; null until location lookups exist. */
  travelTimes: TravelTime[] | null;
  nearbyServices: NearbyService[] | null;
};

export type AnalyzeResponse = {
  estimatedRentCents: number | null;
  estimateUnavailableReason: EstimateUnavailableReason | null;
  /** Null when the model is unavailable. */
  modelVersion: string | null;
  /** Asking minus estimated rent; null if either is missing. */
  rentDifferenceCents: number | null;
  suitability: Suitability;
  location: LocationResults;
  /** ISO 8601. */
  analyzedAt: string;
};

export type GeocodeResult = {
  label: string;
  latitude: number;
  longitude: number;
  /** Null outside coverage. */
  city: string | null;
};

export type ModelInfo = {
  version: string;
  validationMaeCents: number;
  featureImportance: { feature: string; importance: number }[];
};

const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BASE_URL) throw new Error('EXPO_PUBLIC_API_URL is not set.');
  const res = await fetch(`${BASE_URL}${path}`, init);
  if (!res.ok) throw new Error(`${init?.method ?? 'GET'} ${path} failed: ${res.status}`);
  return (await res.json()) as T;
}

export function analyze(body: AnalyzeRequest): Promise<AnalyzeResponse> {
  return request('/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function geocode(query: string): Promise<GeocodeResult[]> {
  return request(`/geocode?q=${encodeURIComponent(query)}`);
}

export function getModel(): Promise<ModelInfo> {
  return request('/model');
}

// Fixtures (illustrative values) so mobile can build before the backend lands.
// The analyze pair is the same as in backend/tests/test_schemas.py.
export const FIXTURES = {
  analyzeRequest: {
    apartment: {
      latitude: 46.5598,
      longitude: 15.6385,
      sizeM2: 45,
      rooms: 2,
      floor: 3,
      buildingFloors: 5,
      yearBuilt: 1978,
      askingRentCents: 55000,
      amenities: { balcony: true, lift: false, furnished: true },
    },
    preferences: {
      budgetCents: 50000,
      targetSizeM2: 40,
      destination: { label: 'FERI, Koroška cesta 46', latitude: 46.562063, longitude: 15.623446 },
      amenities: ['balcony', 'parking'],
    },
  },
  analyzeResponse: {
    estimatedRentCents: 52000,
    estimateUnavailableReason: null,
    modelVersion: 'pooled-2026-12-08',
    rentDifferenceCents: 3000,
    suitability: {
      score: 5.5,
      components: [
        { name: 'affordability', value: 4, weight: 0.4, unavailableReason: null },
        { name: 'size', value: 9, weight: 0.2, unavailableReason: null },
        { name: 'location', value: null, weight: 0.2, unavailableReason: 'data_unavailable' },
        { name: 'amenities', value: 5, weight: 0.2, unavailableReason: null },
      ],
    },
    location: { travelTimes: null, nearbyServices: null },
    analyzedAt: '2026-12-12T22:00:00Z',
  },
  outsideCoverageResponse: {
    estimatedRentCents: null,
    estimateUnavailableReason: 'outside_coverage',
    modelVersion: 'pooled-2026-12-08',
    rentDifferenceCents: null,
    suitability: {
      score: null,
      components: [
        { name: 'affordability', value: null, weight: 0.4, unavailableReason: 'preference_not_set' },
        { name: 'size', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
        { name: 'location', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
        { name: 'amenities', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
      ],
    },
    location: { travelTimes: null, nearbyServices: null },
    analyzedAt: '2026-12-12T22:00:00Z',
  },
  geocodeResults: [
    { label: 'Koroška cesta 46, Maribor', latitude: 46.562063, longitude: 15.623446, city: 'Maribor' },
  ],
  model: {
    version: 'pooled-2026-12-08',
    validationMaeCents: 7875,
    featureImportance: [
      { feature: 'squareMeters', importance: 0.4 },
      { feature: 'centreDistance', importance: 0.2 },
    ],
  },
} satisfies {
  analyzeRequest: AnalyzeRequest;
  analyzeResponse: AnalyzeResponse;
  outsideCoverageResponse: AnalyzeResponse;
  geocodeResults: GeocodeResult[];
  model: ModelInfo;
};
