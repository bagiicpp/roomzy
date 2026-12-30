# Roomzy: Technical Design

Describes the system as built (2026-12-28). Decisions and their reasons are in [CONTEXT.md](../CONTEXT.md).

## Architecture

```mermaid
flowchart LR
    Student[Student] --> App[React Native and Expo app]
    App <--> Local[(Device SQLite database)]
    App -->|HTTPS: apartment and preferences| API[FastAPI backend on Render]
    API --> Model[Rent model, likely range and explanation]
    API --> Scoring[Suitability score]
    API --> Location[Location lookup with cache]
    Location --> Providers[Overpass and OpenRouteService]
    API -->|address search| Photon[Photon, hosted by OpenRouteService]
    App -->|HTTPS: a listing picture| API
    API --> Reader[Tesseract, in the API container]
    Data[Germany and Poland rental data] --> Training[Offline training and evaluation]
    Training --> Release[Model artifact in a GitHub Release]
    Release -->|downloaded at startup| Model
```

The app collects input, presents results and stores preferences, saved apartments and their latest Analysis on the device. Settings (theme and language) are kept on the phone too and are never sent (decision 11). The backend keeps no accounts and no user data; it computes one whole Analysis per request (decision 9) and reads listing pictures without keeping them (decisions 12 and 13). Training is separate from the request path.

## Technologies

| Area | Technology |
| --- | --- |
| Mobile | React Native, Expo with Expo Router, TypeScript, NativeWind with React Native Reusables, `react-native-maps` |
| API | Python, FastAPI, httpx |
| ML | scikit-learn (gradient boosting), SHAP for explanations, pandas |
| Storage | SQLite on the device (`expo-sqlite`); its key-value store for Settings and the form draft |
| Listing pictures | `expo-image-picker` and `expo-image-manipulator` in the app; Tesseract with the Slovenian model, and Pillow, in the backend |
| Address search | Photon, hosted by OpenRouteService (OpenStreetMap data) |
| Nearby services | Overpass (OpenStreetMap data), with a stored extract of Maribor and Ljubljana when it fails (decision 14) |
| Travel times | OpenRouteService: walking and cycling |
| Hosting | Render, built from the `Dockerfile` (decision 10) |
| CI | GitHub Actions: ruff, pytest, type checking, lint |

The app shows the attribution these providers require.

## Runtime data flow

1. The app validates the form and sends the apartment and preferences to `POST /analyze`.
2. The backend validates the request and checks coverage: within 10 km of the centre of Maribor or Ljubljana.
3. The model estimates the rent, its likely range and its explanation. The asking rent is not a model input.
4. The location lookup gets travel times to the destination and services within 1 km. If Overpass fails, the services come from `backend/services.json`.
5. The suitability score is computed from the apartment, the preferences and the travel times.
6. The response carries every part, or the reason it is unavailable, with the model version and time.
7. If the student saves the apartment, the app stores it with its Analysis.

One failing provider makes only its own part unavailable. The backend never substitutes made-up values.

## Data model

See the [entity-relationship model](ER-MODEL.md).

## API

The contract is `backend/schemas.py`, mirrored by `mobile/src/lib/api.ts`. Changing it needs a pull request approved by both members (decision 3).

| Operation | Purpose |
| --- | --- |
| `POST /analyze` | The whole Analysis for one apartment and the student's preferences |
| `GET /geocode?q=` | Address search; says which covered city each result is in |
| `POST /listing-picture` | Form values read from one listing picture |
| `GET /model` | Model version, validation error and model-wide feature importance |
| `GET /health` | Whether the backend responds |

Fields are camelCase JSON, money is integer EUR cents, and a missing value is null. `/analyze` is limited to 10 requests a minute per client, `/geocode` to 60 and `/listing-picture` to 6; above that they answer 429 with `Retry-After`. Location answers are cached for a day and address searches for a week, in memory. One analysis spends about 15 seconds at most on providers.

## Listing pictures

1. The student chooses a screenshot or takes a photo. The phone applies its rotation, shrinks it to at most 1600 px on the longest side, saves it as JPEG without metadata and deletes its own temporary copies.
2. `POST /listing-picture` takes the raw picture as the request body, `image/jpeg` or `image/png`, at most 3 MiB and 6 million pixels. Size and format are checked before the pixels are decoded.
3. Tesseract with the Slovenian model, which also reads English, runs as a subprocess inside the API container. It gets the picture on stdin and answers on stdout, so our code writes neither to disk, and neither is logged or kept.
4. Rules in `backend/pictures.py` turn the text into form values. Nothing is guessed: a value that is missing, unclear, contradicted or outside the form's limits is left out.
5. The app fills the empty fields with them. An address only goes into the address search.

| Answer | Code | When |
| --- | --- | --- |
| 413 | `picture_too_large` | Over 3 MiB or 6 million pixels |
| 415 | `picture_not_accepted` | Another format, or not a picture |
| 422 | `nothing_read` | A fine picture with no form value found |
| 429 | `rate_limited` | More than 6 pictures a minute from one client |
| 503 | `reader_busy` | Another picture is being read |
| 503 | `reader_failed` | Recognition failed or took over 30 seconds |

One picture is read at a time, on one thread and at a lower priority, so `/analyze` goes first.

**Measured locally**, in a container limited to 512 MB and 0.1 CPU, on made-up pictures:

| Picture | Time |
| --- | --- |
| Screenshot, 1600 px | 15.9 s |
| Blurred and rotated picture, 1600 px | 13.9 s |
| 2400 px | Over the 30 s limit |

Memory peaked at 224 MB for the whole API, the rent model included.

**Measured on Render** on 2026-12-29 (model `pooled-2026-12-22`), on other made-up pictures, one every 11 s. Times include the network.

| Picture | Pictures | Median | Longest | Rent, size, rooms and address |
| --- | --- | --- | --- | --- |
| Screenshot, 720 × 1600 px | 4 | 2.9 s | 3.2 s | All right |
| Blurred and rotated picture, 1200 × 1600 px | 4 | 2.7 s | 2.9 s | All right |

The API stayed up: `/analyze` and `/health` answered 200 right after, and of two pictures sent at once one was read and the other got `reader_busy`. Memory on Render was not measured, and accuracy on real listing pictures is not measured yet (#89, #93).

## Machine learning

The [model card](MODEL-CARD.md) describes the production model, its data, results and limits. [ml/data-sources.md](../ml/data-sources.md) records every experiment.

1. **Data.** No usable Slovenian rental dataset was found, so one model is trained on German and Polish listings together, with equal weight per country (decision 6).
2. **Target.** Rent per m² relative to the city median, which removes currency and price-level differences between countries. City medians for Slovenia come from UIRS.
3. **Evaluation.** A fixed 80/20 split per country (seed 42) with MAE against a city-median baseline, and 60 Slovenian validation listings never used for training or tuning (the pooled setup was chosen partly on the first 30). The split is random by listing, so a relisted apartment can appear on both sides.
4. **Comparing models.** A paired bootstrap on the per-listing errors. A change is adopted only if it is clearly better.
5. **Artifact.** `ml/train.py` trains on all rows and writes the model, the likely-range models and metadata, published as a GitHub Release. The scikit-learn version must match the one recorded in the metadata.
6. **Explanation.** SHAP contributions per estimate, grouped and converted to euros, kept apart from model-wide importance.

## Suitability score

Each component is 0 to 10; the score is their weighted mean. The student can change the weights.

| Component | Default weight | 10 points | 0 points |
| --- | --- | --- | --- |
| Affordability | 30 | Asking rent at or under budget | 130 % of budget |
| Location | 30 | 10 minutes or less to the destination, by the fastest way | 45 minutes or more |
| Size | 20 | At the target size | 50 % below or 100 % above it |
| Amenities | 20 | All desired amenities present | None present |

Values in between are linear. A component without its preference or data is unavailable: it is left out and the other weights are scaled up, so missing input never counts as 0. An unknown amenity is left out of the share.

## Validation and data handling

- Input is validated in the app and by the backend's schemas.
- Model artifacts are Python pickles, so they are loaded only from the team's own releases.
- Saved data stays on the device until the student deletes it or the app; there is no backup.
- The coordinates of the apartment and destination go to OpenRouteService and those of the apartment to Overpass; address searches go to the Photon service OpenRouteService hosts.
- The OpenRouteService key is a secret in Render and never reaches the app.
- A listing picture goes only to our own backend, never to an outside service.

Automated tests cover invalid input, an unavailable model, failing and slow providers, caching, rate limits, scoring, the ML code and, on made-up texts, reading listing pictures. The deployed system is checked as described in [E2E-CHECK.md](E2E-CHECK.md).
