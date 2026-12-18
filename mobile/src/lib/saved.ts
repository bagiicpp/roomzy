// Saved apartments and their latest Analysis (schema version 3 in database.ts).
// Writes use withTransactionAsync on the app connection, where foreign keys are on:
// an exclusive transaction opens a new connection that would not cascade deletes.
import type { SQLiteDatabase } from 'expo-sqlite';

import type {
  AnalyzeResponse,
  Apartment,
  ComponentUnavailableReason,
  EstimateUnavailableReason,
  NearbyService,
  NearbyServicesUnavailableReason,
  ScoreComponent,
  ServiceCategory,
  TravelMode,
  TravelTimesUnavailableReason,
} from './api';
import { getPreferencesRevision } from './database';
import { AMENITIES, type AmenityCode } from './preferences';

export type SavedItem = {
  id: number;
  locationLabel: string;
  sizeM2: number;
  rooms: number;
  askingRentCents: number | null;
  estimatedRentCents: number | null;
  suitabilityScore: number | null;
  /** Components with a value, out of all of them. */
  scoredComponents: number;
  totalComponents: number;
  outdated: boolean;
};

export type SavedApartment = {
  apartment: Apartment;
  locationLabel: string;
  analysis: AnalyzeResponse;
  outdated: boolean;
};

async function insertAnalysis(
  db: SQLiteDatabase,
  apartmentId: number,
  a: AnalyzeResponse,
  preferencesRevision: number | null,
) {
  const { location } = a;
  const { lastInsertRowId: id } = await db.runAsync(
    `INSERT INTO analysis (apartment_id, preferences_revision, estimated_rent_cents,
       estimate_unavailable_reason, model_version, rent_difference_cents, suitability_score,
       travel_times_unavailable_reason, nearby_services_unavailable_reason, attribution, analyzed_at,
       base_rent_cents, estimated_rent_low_cents, estimated_rent_high_cents)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    apartmentId,
    preferencesRevision,
    a.estimatedRentCents,
    a.estimateUnavailableReason,
    a.modelVersion,
    a.rentDifferenceCents,
    a.suitability.score,
    location.travelTimesUnavailableReason,
    location.nearbyServicesUnavailableReason,
    JSON.stringify(location.attribution),
    a.analyzedAt,
    a.explanation?.baseRentCents ?? null,
    a.estimatedRentRange?.lowCents ?? null,
    a.estimatedRentRange?.highCents ?? null,
  );
  for (const c of a.explanation?.contributions ?? []) {
    await db.runAsync(
      'INSERT INTO feature_contribution (analysis_id, feature, contribution_cents) VALUES (?, ?, ?)',
      id,
      c.feature,
      c.contributionCents,
    );
  }
  for (const c of a.suitability.components) {
    await db.runAsync(
      'INSERT INTO score_component (analysis_id, name, value, weight, unavailable_reason) VALUES (?, ?, ?, ?, ?)',
      id,
      c.name,
      c.value,
      c.weight,
      c.unavailableReason,
    );
  }
  for (const t of location.travelTimes ?? []) {
    await db.runAsync('INSERT INTO travel_time (analysis_id, mode, minutes) VALUES (?, ?, ?)', id, t.mode, t.minutes);
  }
  for (const s of location.nearbyServices ?? []) {
    await db.runAsync(
      'INSERT INTO nearby_service (analysis_id, category, count, nearest_name, nearest_distance_m) VALUES (?, ?, ?, ?, ?)',
      id,
      s.category,
      s.count,
      s.nearestName,
      s.nearestDistanceM,
    );
  }
}

/** Stores a new apartment with its Analysis in one transaction; returns the apartment id. */
export async function saveApartment(
  db: SQLiteDatabase,
  apartment: Apartment,
  locationLabel: string,
  analysis: AnalyzeResponse,
  preferencesRevision: number | null,
): Promise<number> {
  let id = 0;
  await db.withTransactionAsync(async () => {
    const now = new Date().toISOString();
    ({ lastInsertRowId: id } = await db.runAsync(
      `INSERT INTO apartment (location_label, latitude, longitude, size_m2, rooms, floor,
         building_floors, year_built, asking_rent_cents, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      locationLabel,
      apartment.latitude,
      apartment.longitude,
      apartment.sizeM2,
      apartment.rooms,
      apartment.floor ?? null,
      apartment.buildingFloors ?? null,
      apartment.yearBuilt ?? null,
      apartment.askingRentCents ?? null,
      now,
      now,
    ));
    for (const { code } of AMENITIES) {
      const has = apartment.amenities?.[code];
      await db.runAsync(
        'INSERT INTO apartment_amenity (apartment_id, amenity_id, availability) SELECT ?, id, ? FROM amenity WHERE code = ?',
        id,
        has === undefined ? 'unknown' : has ? 'present' : 'absent',
        code,
      );
    }
    await insertAnalysis(db, id, analysis, preferencesRevision);
  });
  return id;
}

/** The id the next saved apartment gets (SQLite gives the highest id plus one). */
export async function nextApartmentId(db: SQLiteDatabase): Promise<number> {
  const row = await db.getFirstAsync<{ id: number }>('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM apartment');
  return row!.id;
}

/** Re-analyze: swaps in a new Analysis; the old one and its rows go in the same transaction. */
export async function replaceAnalysis(
  db: SQLiteDatabase,
  apartmentId: number,
  analysis: AnalyzeResponse,
  preferencesRevision: number | null,
) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM analysis WHERE apartment_id = ?', apartmentId); // children cascade
    await insertAnalysis(db, apartmentId, analysis, preferencesRevision);
  });
}

/** Deletes the apartment; its amenities and Analysis cascade. */
export async function deleteApartment(db: SQLiteDatabase, apartmentId: number) {
  await db.runAsync('DELETE FROM apartment WHERE id = ?', apartmentId);
}

/** Newest first. Outdated: made under another preferences revision than the current one. */
export async function listSaved(db: SQLiteDatabase): Promise<SavedItem[]> {
  const current = await getPreferencesRevision(db);
  const rows = await db.getAllAsync<{
    id: number;
    location_label: string;
    size_m2: number;
    rooms: number;
    asking_rent_cents: number | null;
    estimated_rent_cents: number | null;
    suitability_score: number | null;
    preferences_revision: number | null;
    scored: number;
    total: number;
  }>(
    `SELECT a.id, a.location_label, a.size_m2, a.rooms, a.asking_rent_cents, n.estimated_rent_cents,
       n.suitability_score, n.preferences_revision,
       (SELECT COUNT(value) FROM score_component WHERE analysis_id = n.id) AS scored,
       (SELECT COUNT(*) FROM score_component WHERE analysis_id = n.id) AS total
     FROM apartment a JOIN analysis n ON n.apartment_id = a.id
     ORDER BY a.id DESC`,
  );
  return rows.map((r) => ({
    id: r.id,
    locationLabel: r.location_label,
    sizeM2: r.size_m2,
    rooms: r.rooms,
    askingRentCents: r.asking_rent_cents,
    estimatedRentCents: r.estimated_rent_cents,
    suitabilityScore: r.suitability_score,
    scoredComponents: r.scored,
    totalComponents: r.total,
    outdated: r.preferences_revision !== current,
  }));
}

/** Rebuilds the contract Apartment and AnalyzeResponse from the tables; null if not found. */
export async function loadSaved(db: SQLiteDatabase, apartmentId: number): Promise<SavedApartment | null> {
  const a = await db.getFirstAsync<{
    location_label: string;
    latitude: number;
    longitude: number;
    size_m2: number;
    rooms: number;
    floor: number | null;
    building_floors: number | null;
    year_built: number | null;
    asking_rent_cents: number | null;
  }>('SELECT * FROM apartment WHERE id = ?', apartmentId);
  const n = await db.getFirstAsync<{
    id: number;
    preferences_revision: number | null;
    estimated_rent_cents: number | null;
    estimate_unavailable_reason: EstimateUnavailableReason | null;
    model_version: string | null;
    rent_difference_cents: number | null;
    suitability_score: number | null;
    travel_times_unavailable_reason: TravelTimesUnavailableReason | null;
    nearby_services_unavailable_reason: NearbyServicesUnavailableReason | null;
    attribution: string;
    analyzed_at: string;
    base_rent_cents: number | null;
    estimated_rent_low_cents: number | null;
    estimated_rent_high_cents: number | null;
  }>('SELECT * FROM analysis WHERE apartment_id = ?', apartmentId);
  if (!a || !n) return null;

  const present = await db.getAllAsync<{ code: AmenityCode; availability: 'present' | 'absent' }>(
    `SELECT m.code, p.availability FROM apartment_amenity p JOIN amenity m ON m.id = p.amenity_id
     WHERE p.apartment_id = ? AND p.availability != 'unknown'`,
    apartmentId,
  );
  const components = await db.getAllAsync<{
    name: ScoreComponent['name'];
    value: number | null;
    weight: number;
    unavailable_reason: ComponentUnavailableReason | null;
  }>('SELECT * FROM score_component WHERE analysis_id = ? ORDER BY rowid', n.id);
  const contributions = await db.getAllAsync<{ feature: string; contribution_cents: number }>(
    'SELECT feature, contribution_cents FROM feature_contribution WHERE analysis_id = ? ORDER BY rowid',
    n.id,
  );
  const travelTimes = await db.getAllAsync<{ mode: TravelMode; minutes: number }>(
    'SELECT mode, minutes FROM travel_time WHERE analysis_id = ? ORDER BY rowid',
    n.id,
  );
  const services = await db.getAllAsync<{
    category: ServiceCategory;
    count: number;
    nearest_name: string | null;
    nearest_distance_m: number | null;
  }>('SELECT * FROM nearby_service WHERE analysis_id = ? ORDER BY rowid', n.id);

  const apartment: Apartment = {
    latitude: a.latitude,
    longitude: a.longitude,
    sizeM2: a.size_m2,
    rooms: a.rooms,
    floor: a.floor,
    buildingFloors: a.building_floors,
    yearBuilt: a.year_built,
    askingRentCents: a.asking_rent_cents,
    amenities: Object.fromEntries(present.map((p) => [p.code, p.availability === 'present'])),
  };
  const analysis: AnalyzeResponse = {
    estimatedRentCents: n.estimated_rent_cents,
    estimateUnavailableReason: n.estimate_unavailable_reason,
    estimatedRentRange:
      n.estimated_rent_low_cents == null || n.estimated_rent_high_cents == null
        ? null
        : { lowCents: n.estimated_rent_low_cents, highCents: n.estimated_rent_high_cents },
    modelVersion: n.model_version,
    rentDifferenceCents: n.rent_difference_cents,
    explanation:
      n.base_rent_cents == null
        ? null
        : {
            baseRentCents: n.base_rent_cents,
            contributions: contributions.map((c) => ({
              feature: c.feature,
              contributionCents: c.contribution_cents,
            })),
          },
    suitability: {
      score: n.suitability_score,
      components: components.map((c) => ({
        name: c.name,
        value: c.value,
        weight: c.weight,
        unavailableReason: c.unavailable_reason,
      })),
    },
    location: {
      // A list is null exactly when its unavailable reason is set (contract).
      travelTimes: n.travel_times_unavailable_reason ? null : travelTimes,
      travelTimesUnavailableReason: n.travel_times_unavailable_reason,
      nearbyServices: n.nearby_services_unavailable_reason
        ? null
        : services.map(
            (s): NearbyService => ({
              category: s.category,
              count: s.count,
              nearestName: s.nearest_name,
              nearestDistanceM: s.nearest_distance_m,
            }),
          ),
      nearbyServicesUnavailableReason: n.nearby_services_unavailable_reason,
      attribution: JSON.parse(n.attribution) as string[],
    },
    analyzedAt: n.analyzed_at,
  };
  return {
    apartment,
    locationLabel: a.location_label,
    analysis,
    outdated: n.preferences_revision !== (await getPreferencesRevision(db)),
  };
}
