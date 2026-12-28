// API contract with the backend (issue #19, CONTEXT.md decision 3).
// Mirrors backend/schemas.py; changing it needs a PR approved by both.
// Money in integer EUR cents (rent per month, excluding utilities and deposits).
// A missing value is null, never 0.
// /analyze, /geocode and /listing-picture answer 429 when one client sends too many requests;
// request() below turns it, like any non-OK status, into a thrown Error.
import type { Destination } from './destinations';
import type { AmenityCode } from './preferences';

export type ScoreComponentName = 'affordability' | 'size' | 'location' | 'amenities';
export type TravelMode = 'walk' | 'bike' | 'transit' | 'car';
export type EstimateUnavailableReason = 'outside_coverage' | 'model_unavailable';
export type ComponentUnavailableReason = 'preference_not_set' | 'data_unavailable';
export type ServiceCategory = 'grocery' | 'transit_stop' | 'pharmacy' | 'gym';
export type TravelTimesUnavailableReason = 'destination_not_set' | 'provider_unavailable';
export type NearbyServicesUnavailableReason = 'provider_unavailable';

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
  /** Relative weights, integers 0–100 (need not sum to 100). A component left out uses its v1 default. */
  weights?: Partial<Record<ScoreComponentName, number>>;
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
/** Within walking distance (1 km straight line) of the apartment. */
export type NearbyService = {
  category: ServiceCategory;
  count: number;
  /** Null when count is 0 or the place has no name. */
  nearestName: string | null;
  /** Walking distance; null when count is 0 or the walking distance is unavailable. */
  nearestDistanceM: number | null;
};

export type LocationResults = {
  /** To the preferred destination; null when unavailable, with the reason. */
  travelTimes: TravelTime[] | null;
  travelTimesUnavailableReason: TravelTimesUnavailableReason | null;
  /** One per category, always all four; null when unavailable, with the reason. */
  nearbyServices: NearbyService[] | null;
  nearbyServicesUnavailableReason: NearbyServicesUnavailableReason | null;
  /** Data credits the app has to show next to these results. */
  attribution: string[];
};

export type FeatureContribution = {
  /** Human-readable group of model inputs, e.g. "Size". */
  feature: string;
  /** Signed: how much the group moved the estimate. */
  contributionCents: number;
};

export type Explanation = {
  /** The model's average estimate for an apartment of this size in this city. */
  baseRentCents: number;
  /** Every group, largest absolute contribution first. Always baseRentCents + sum(contributionCents) === estimatedRentCents exactly. */
  contributions: FeatureContribution[];
};

/** Likely range of the rent: the model's 10th to 90th percentile. Always lowCents <= estimatedRentCents <= highCents. */
export type RentRange = {
  lowCents: number;
  highCents: number;
};

export type AnalyzeResponse = {
  estimatedRentCents: number | null;
  estimateUnavailableReason: EstimateUnavailableReason | null;
  /** Null whenever estimatedRentCents is null, or the model has no range. */
  estimatedRentRange: RentRange | null;
  /** Null when the model is unavailable. */
  modelVersion: string | null;
  /** Asking minus estimated rent; null if either is missing. */
  rentDifferenceCents: number | null;
  /** Null whenever estimatedRentCents is null. */
  explanation: Explanation | null;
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

/** POST /listing-picture takes one image/jpeg or image/png as the raw request body, at most this size. */
export const MAX_PICTURE_BYTES = 3 * 1024 * 1024;

/** The `detail` of a refused or failed POST /listing-picture (413, 415, 422, 503, 503, 429). */
export type ListingPictureError =
  | 'picture_too_large'
  | 'picture_not_accepted'
  | 'nothing_read'
  | 'reader_busy'
  | 'reader_failed'
  | 'rate_limited';

/** Form values read from a listing picture; null when not read, never guessed. At least one is set. */
export type ListingPictureValues = {
  /** A search text, never a chosen location. */
  addressText: string | null;
  askingRentCents: number | null;
  /** Whether the listing says the rent includes utilities; null when it doesn't say. */
  utilitiesIncluded: boolean | null;
  sizeM2: number | null;
  rooms: number | null;
  /** 0 is the ground floor. */
  floor: number | null;
  buildingFloors: number | null;
  yearBuilt: number | null;
  /** Only amenities the listing mentions; a code left out is unknown. */
  amenities: Partial<Record<AmenityCode, boolean>>;
};

const BASE_URL = process.env.EXPO_PUBLIC_API_URL;

/** The request never got an answer; any other error means the server failed. */
class ConnectionError extends Error {}

export type Failure = 'connection' | 'server';
export const failureOf = (error: unknown): Failure => (error instanceof ConnectionError ? 'connection' : 'server');

/** The server answered with an error; `detail` is what its body says, if anything. */
class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly detail: unknown,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (!BASE_URL) throw new Error('EXPO_PUBLIC_API_URL is not set.');
  const res = await fetch(`${BASE_URL}${path}`, init).catch((error) => {
    throw new ConnectionError(String(error));
  });
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    throw new HttpError(`${init?.method ?? 'GET'} ${path} failed: ${res.status}`, res.status, detail);
  }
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

/** `picture` is the bytes of a JPEG. */
export function readListingPicture(picture: ArrayBuffer): Promise<ListingPictureValues> {
  return request('/listing-picture', { method: 'POST', headers: { 'Content-Type': 'image/jpeg' }, body: picture });
}

const PICTURE_ERRORS: readonly ListingPictureError[] = [
  'picture_too_large',
  'picture_not_accepted',
  'nothing_read',
  'reader_busy',
  'reader_failed',
  'rate_limited',
];

export function pictureFailureOf(error: unknown): ListingPictureError | Failure {
  if (!(error instanceof HttpError)) return failureOf(error);
  if (error.status === 429) return 'rate_limited';
  return PICTURE_ERRORS.find((code) => code === error.detail) ?? 'server';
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
    estimatedRentRange: { lowCents: 46000, highCents: 61000 },
    modelVersion: 'pooled-2026-12-08',
    rentDifferenceCents: 3000,
    explanation: {
      baseRentCents: 48000,
      contributions: [
        { feature: 'Location', contributionCents: 4500 },
        { feature: 'Building age', contributionCents: -2500 },
        { feature: 'Size', contributionCents: 1800 },
        { feature: 'Balcony and lift', contributionCents: 1200 },
        { feature: 'Floor', contributionCents: -600 },
        { feature: 'Rooms', contributionCents: -400 },
      ],
    },
    suitability: {
      score: 5.5,
      components: [
        { name: 'affordability', value: 4, weight: 0.4, unavailableReason: null },
        { name: 'size', value: 9, weight: 0.2, unavailableReason: null },
        { name: 'location', value: null, weight: 0.2, unavailableReason: 'data_unavailable' },
        { name: 'amenities', value: 5, weight: 0.2, unavailableReason: null },
      ],
    },
    location: {
      travelTimes: [
        { mode: 'walk', minutes: 14 },
        { mode: 'bike', minutes: 5 },
      ],
      travelTimesUnavailableReason: null,
      nearbyServices: [
        { category: 'grocery', count: 3, nearestName: 'Spar', nearestDistanceM: 180 },
        { category: 'transit_stop', count: 5, nearestName: null, nearestDistanceM: 90 },
        { category: 'pharmacy', count: 1, nearestName: 'Lekarna Tabor', nearestDistanceM: 650 },
        { category: 'gym', count: 0, nearestName: null, nearestDistanceM: null },
      ],
      nearbyServicesUnavailableReason: null,
      attribution: ['(c) openrouteservice.org by HeiGIT', '(c) OpenStreetMap contributors'],
    },
    analyzedAt: '2026-12-12T22:00:00Z',
  },
  outsideCoverageResponse: {
    estimatedRentCents: null,
    estimateUnavailableReason: 'outside_coverage',
    estimatedRentRange: null,
    modelVersion: 'pooled-2026-12-08',
    rentDifferenceCents: null,
    explanation: null,
    suitability: {
      score: null,
      components: [
        { name: 'affordability', value: null, weight: 0.4, unavailableReason: 'preference_not_set' },
        { name: 'size', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
        { name: 'location', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
        { name: 'amenities', value: null, weight: 0.2, unavailableReason: 'preference_not_set' },
      ],
    },
    location: {
      travelTimes: null,
      travelTimesUnavailableReason: 'destination_not_set',
      nearbyServices: null,
      nearbyServicesUnavailableReason: 'provider_unavailable',
      attribution: ['(c) openrouteservice.org by HeiGIT', '(c) OpenStreetMap contributors'],
    },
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
  listingPicture: {
    addressText: 'Koroška cesta 46, Maribor',
    askingRentCents: 65000,
    utilitiesIncluded: false,
    sizeM2: 45.5,
    rooms: 2,
    floor: 3,
    buildingFloors: 5,
    yearBuilt: 1980,
    amenities: { balcony: true },
  },
} satisfies {
  analyzeRequest: AnalyzeRequest;
  analyzeResponse: AnalyzeResponse;
  outsideCoverageResponse: AnalyzeResponse;
  geocodeResults: GeocodeResult[];
  model: ModelInfo;
  listingPicture: ListingPictureValues;
};
