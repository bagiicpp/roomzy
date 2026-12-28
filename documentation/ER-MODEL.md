# Roomzy: Entity-Relationship Model

The on-device SQLite database as built, schema version 6. The source of truth is `mobile/src/lib/database.ts`, which creates and upgrades it.

Training data and model artifacts are not part of this model: they live on the ML side, and the device only records which model version produced an Analysis.

## Diagram

```mermaid
erDiagram
    PREFERENCES ||--o{ PREFERRED_AMENITY : wants
    AMENITY ||--o{ PREFERRED_AMENITY : "is wanted in"
    APARTMENT ||--o{ APARTMENT_AMENITY : has
    AMENITY ||--o{ APARTMENT_AMENITY : "is described in"
    APARTMENT ||--|| ANALYSIS : "has latest"
    ANALYSIS ||--o{ SCORE_COMPONENT : "consists of"
    ANALYSIS ||--o{ TRAVEL_TIME : lists
    ANALYSIS ||--o{ NEARBY_SERVICE : lists
    ANALYSIS ||--o{ FEATURE_CONTRIBUTION : "is explained by"

    PREFERENCES {
        integer id PK "always 1"
        integer revision "incremented on every save"
        integer budget_cents "nullable, EUR/month excl. utilities"
        real target_size_m2 "nullable"
        text destination_label "nullable"
        real destination_latitude "nullable"
        real destination_longitude "nullable"
        integer weight_affordability "nullable = default"
        integer weight_location "nullable = default"
        integer weight_size "nullable = default"
        integer weight_amenities "nullable = default"
        text updated_at
    }
    AMENITY {
        integer id PK
        text code UK "balcony | lift | furnished | parking"
    }
    PREFERRED_AMENITY {
        integer preferences_id PK, FK
        integer amenity_id PK, FK
    }
    APARTMENT {
        integer id PK
        text location_label
        real latitude
        real longitude
        real size_m2
        real rooms
        integer floor "nullable"
        integer building_floors "nullable"
        integer year_built "nullable"
        integer asking_rent_cents "nullable, EUR/month excl. utilities"
        text created_at
        text updated_at
    }
    APARTMENT_AMENITY {
        integer apartment_id PK, FK
        integer amenity_id PK, FK
        text availability "present | absent | unknown"
    }
    ANALYSIS {
        integer id PK
        integer apartment_id FK, UK
        integer preferences_revision "nullable"
        integer estimated_rent_cents "nullable"
        text estimate_unavailable_reason "nullable"
        integer estimated_rent_low_cents "nullable, likely range"
        integer estimated_rent_high_cents "nullable, likely range"
        integer base_rent_cents "nullable, start of the explanation"
        integer rent_difference_cents "nullable, asking minus estimated"
        text model_version "nullable"
        real suitability_score "nullable, 0-10"
        text travel_times_unavailable_reason "nullable"
        text nearby_services_unavailable_reason "nullable"
        text attribution "JSON array of data credits"
        text analyzed_at
    }
    SCORE_COMPONENT {
        integer analysis_id PK, FK
        text name PK "affordability | size | location | amenities"
        real value "nullable, 0-10"
        real weight "0-1, as used in the score"
        text unavailable_reason "nullable"
    }
    TRAVEL_TIME {
        integer analysis_id PK, FK
        text mode PK "walk | bike"
        real minutes
    }
    NEARBY_SERVICE {
        integer analysis_id PK, FK
        text category PK "grocery | transit_stop | pharmacy | gym"
        integer count "within 1 km, straight line"
        text nearest_name "nullable"
        real nearest_distance_m "nullable, walking"
    }
    FEATURE_CONTRIBUTION {
        integer analysis_id PK, FK
        text feature PK "e.g. Size, Building age"
        integer contribution_cents "signed"
    }
```

A single-row table `onboarding` (`id`, `seen_at`) records that the first-launch preferences prompt was shown. It has no relationships.

## Entities

| Entity | Meaning |
| --- | --- |
| **Preferences** | The student's single profile. Every field can stay unset. |
| **Amenity** | The fixed list of amenities, shared by preferences and apartments. Display names come from the app's translations. |
| **Preferred amenity** | An amenity the student wants. |
| **Apartment** | An apartment the student entered and saved. |
| **Apartment amenity** | Whether an apartment has a given amenity. `unknown` is stored explicitly so it is never confused with `absent`. |
| **Analysis** | The latest snapshot of results for one apartment. |
| **Score component** | One criterion of the suitability score. |
| **Travel time** | Time to the preferred destination for one way of travelling. |
| **Nearby service** | Count and nearest place of one category near the apartment. |
| **Feature contribution** | How much one group of characteristics moved this apartment's estimated rent. |

## Relationships and cardinalities

| Relationship | Cardinality | Rule |
| --- | --- | --- |
| Preferences – Amenity (via Preferred amenity) | M:N | A student can want several amenities. |
| Apartment – Amenity (via Apartment amenity) | M:N | One row per amenity, with its availability. |
| Apartment – Analysis | 1:1 | Saved together in one transaction. Re-analyzing replaces the Analysis; deleting the apartment deletes it. |
| Analysis – Score component | 1 : 4 | One row per criterion; deleted with the Analysis. |
| Analysis – Travel time, Nearby service, Feature contribution | 1 : 0..N | None when unavailable; deleted with the Analysis. |

An Analysis stores the preferences **revision** it was made under, not a foreign key: preferences are overwritten on save, so an older revision no longer exists as a row.

## Rules

- Money is stored as integer EUR cents; rent is EUR/month excluding utilities and deposits.
- Missing values are `NULL`, never `0`, with a reason next to them where the app has to explain why. A service that could not be looked up differs from one that was looked up and not found (`count` 0).
- The asking rent is never an input to the estimated rent.
- `base_rent_cents` plus all contributions equals `estimated_rent_cents`.
- An Analysis is outdated when its `preferences_revision` differs from the current one.
- The draft of the entry form and the model-wide feature importance are not part of this schema.
- Settings (theme and language) are not either: they are in the app's key-value store (`expo-sqlite/kv-store`), like the draft.
- A listing picture and its text are never stored. Only the values it filled in reach the draft and, if saved, the apartment.
