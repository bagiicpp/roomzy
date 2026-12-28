import type { SQLiteDatabase } from 'expo-sqlite';

import { AMENITIES, DEFAULT_WEIGHTS, samePreferences, type AmenityCode, type Preferences } from './preferences';

/** Passed to SQLiteProvider's onInit: creates or upgrades the schema (ER-MODEL.md). */
export async function migrate(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA foreign_keys = ON'); // per connection, not stored
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version < 1) await migrateToV1(db);
  if (version < 2) await migrateToV2(db);
  if (version < 3) await migrateToV3(db);
  if (version < 4) await migrateToV4(db);
  if (version < 5) await migrateToV5(db);
  if (version < 6) await migrateToV6(db);
}

async function migrateToV1(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      CREATE TABLE preferences (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        revision INTEGER NOT NULL,
        budget_cents INTEGER,
        target_size_m2 REAL,
        destination_label TEXT,
        destination_latitude REAL,
        destination_longitude REAL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE amenity (id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE);
      CREATE TABLE preferred_amenity (
        preferences_id INTEGER NOT NULL REFERENCES preferences(id) ON DELETE CASCADE,
        amenity_id INTEGER NOT NULL REFERENCES amenity(id),
        PRIMARY KEY (preferences_id, amenity_id)
      );
    `);
    for (const { code } of AMENITIES) {
      await txn.runAsync('INSERT INTO amenity (code) VALUES (?)', code);
    }
    await txn.execAsync('PRAGMA user_version = 1');
  });
}

/** Saved apartments and their latest Analysis, shaped like the API contract. */
async function migrateToV2(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      CREATE TABLE apartment (
        id INTEGER PRIMARY KEY,
        location_label TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        size_m2 REAL NOT NULL,
        rooms REAL NOT NULL,
        floor INTEGER,
        building_floors INTEGER,
        year_built INTEGER,
        asking_rent_cents INTEGER,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE apartment_amenity (
        apartment_id INTEGER NOT NULL REFERENCES apartment(id) ON DELETE CASCADE,
        amenity_id INTEGER NOT NULL REFERENCES amenity(id),
        availability TEXT NOT NULL CHECK (availability IN ('present', 'absent', 'unknown')),
        PRIMARY KEY (apartment_id, amenity_id)
      );
      CREATE TABLE analysis (
        id INTEGER PRIMARY KEY,
        apartment_id INTEGER NOT NULL UNIQUE REFERENCES apartment(id) ON DELETE CASCADE,
        preferences_revision INTEGER,
        estimated_rent_cents INTEGER,
        estimate_unavailable_reason TEXT,
        model_version TEXT,
        rent_difference_cents INTEGER,
        suitability_score REAL,
        travel_times_unavailable_reason TEXT,
        nearby_services_unavailable_reason TEXT,
        attribution TEXT NOT NULL, -- JSON array of strings
        analyzed_at TEXT NOT NULL
      );
      CREATE TABLE score_component (
        analysis_id INTEGER NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        value REAL,
        weight REAL NOT NULL,
        unavailable_reason TEXT,
        PRIMARY KEY (analysis_id, name)
      );
      CREATE TABLE travel_time (
        analysis_id INTEGER NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
        mode TEXT NOT NULL,
        minutes REAL NOT NULL,
        PRIMARY KEY (analysis_id, mode)
      );
      CREATE TABLE nearby_service (
        analysis_id INTEGER NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
        category TEXT NOT NULL,
        count INTEGER NOT NULL,
        nearest_name TEXT,
        nearest_distance_m REAL,
        PRIMARY KEY (analysis_id, category)
      );
      PRAGMA user_version = 2;
    `);
  });
}

/** The explanation of an Analysis's estimated rent: base rent plus one row per feature group. */
async function migrateToV3(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      ALTER TABLE analysis ADD COLUMN base_rent_cents INTEGER; -- null: no explanation
      CREATE TABLE feature_contribution (
        analysis_id INTEGER NOT NULL REFERENCES analysis(id) ON DELETE CASCADE,
        feature TEXT NOT NULL,
        contribution_cents INTEGER NOT NULL,
        PRIMARY KEY (analysis_id, feature)
      );
      PRAGMA user_version = 3;
    `);
  });
}

/** Score component weights on the preferences profile; NULL means the v1 default. */
async function migrateToV4(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      ALTER TABLE preferences ADD COLUMN weight_affordability INTEGER;
      ALTER TABLE preferences ADD COLUMN weight_location INTEGER;
      ALTER TABLE preferences ADD COLUMN weight_size INTEGER;
      ALTER TABLE preferences ADD COLUMN weight_amenities INTEGER;
      PRAGMA user_version = 4;
    `);
  });
}

/** Single-row flag: the first-launch preferences prompt was shown (saved or skipped). */
async function migrateToV5(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      CREATE TABLE onboarding (id INTEGER PRIMARY KEY CHECK (id = 1), seen_at TEXT NOT NULL);
      PRAGMA user_version = 5;
    `);
  });
}

/** Likely range of the estimated rent (#32); null for Analyses saved before it, or without an estimate. */
async function migrateToV6(db: SQLiteDatabase) {
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.execAsync(`
      ALTER TABLE analysis ADD COLUMN estimated_rent_low_cents INTEGER;
      ALTER TABLE analysis ADD COLUMN estimated_rent_high_cents INTEGER;
      PRAGMA user_version = 6;
    `);
  });
}

/** True once the first-launch preferences prompt has been shown. */
export async function hasSeenOnboarding(db: SQLiteDatabase): Promise<boolean> {
  return (await db.getFirstAsync('SELECT 1 FROM onboarding WHERE id = 1')) !== null;
}

export async function markOnboardingSeen(db: SQLiteDatabase) {
  await db.runAsync('INSERT OR IGNORE INTO onboarding (id, seen_at) VALUES (1, ?)', new Date().toISOString());
}

type PreferencesRow = {
  budget_cents: number | null;
  target_size_m2: number | null;
  destination_label: string | null;
  destination_latitude: number | null;
  destination_longitude: number | null;
  weight_affordability: number | null;
  weight_location: number | null;
  weight_size: number | null;
  weight_amenities: number | null;
};

/** The single preferences profile; everything unset if never saved. Synchronous, so a screen can open filled in. */
export function getPreferences(db: SQLiteDatabase): Preferences {
  const row = db.getFirstSync<PreferencesRow>('SELECT * FROM preferences WHERE id = 1');
  const amenities = db.getAllSync<{ code: AmenityCode }>(
    `SELECT a.code FROM preferred_amenity p JOIN amenity a ON a.id = p.amenity_id
     WHERE p.preferences_id = 1`,
  );
  const destination =
    row?.destination_label && row.destination_latitude !== null && row.destination_longitude !== null
      ? {
          label: row.destination_label,
          latitude: row.destination_latitude,
          longitude: row.destination_longitude,
        }
      : null;
  return {
    budgetCents: row?.budget_cents ?? null,
    targetSizeM2: row?.target_size_m2 ?? null,
    destination,
    amenities: amenities.map((a) => a.code),
    weights: {
      affordability: row?.weight_affordability ?? DEFAULT_WEIGHTS.affordability,
      location: row?.weight_location ?? DEFAULT_WEIGHTS.location,
      size: row?.weight_size ?? DEFAULT_WEIGHTS.size,
      amenities: row?.weight_amenities ?? DEFAULT_WEIGHTS.amenities,
    },
  };
}

/** Revision of the saved preferences; null if never saved. */
export async function getPreferencesRevision(db: SQLiteDatabase): Promise<number | null> {
  const row = await db.getFirstAsync<{ revision: number }>('SELECT revision FROM preferences WHERE id = 1');
  return row?.revision ?? null;
}

/** Saves the profile and increments its revision, in one transaction. Unchanged values are not saved. */
export async function savePreferences(db: SQLiteDatabase, p: Preferences) {
  // A new revision marks every saved Analysis as outdated.
  if (samePreferences(getPreferences(db), p)) return;
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO preferences (id, revision, budget_cents, target_size_m2, destination_label,
         destination_latitude, destination_longitude, updated_at, weight_affordability,
         weight_location, weight_size, weight_amenities)
       VALUES (1, 1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET revision = revision + 1,
         budget_cents = excluded.budget_cents, target_size_m2 = excluded.target_size_m2,
         destination_label = excluded.destination_label,
         destination_latitude = excluded.destination_latitude,
         destination_longitude = excluded.destination_longitude,
         updated_at = excluded.updated_at,
         weight_affordability = excluded.weight_affordability,
         weight_location = excluded.weight_location, weight_size = excluded.weight_size,
         weight_amenities = excluded.weight_amenities`,
      p.budgetCents,
      p.targetSizeM2,
      p.destination?.label ?? null,
      p.destination?.latitude ?? null,
      p.destination?.longitude ?? null,
      new Date().toISOString(),
      p.weights.affordability,
      p.weights.location,
      p.weights.size,
      p.weights.amenities,
    );
    await txn.runAsync('DELETE FROM preferred_amenity WHERE preferences_id = 1');
    for (const code of p.amenities) {
      await txn.runAsync(
        'INSERT INTO preferred_amenity (preferences_id, amenity_id) SELECT 1, id FROM amenity WHERE code = ?',
        code,
      );
    }
  });
}
