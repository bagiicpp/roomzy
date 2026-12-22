# Roomzy — Working Context

Source of truth for both teammates and their Claudes. When this conflicts with `documentation/`, this file wins and `documentation/` gets updated.

## Team and ownership

Members: `bagiicpp`, `JovanObr`.

- ML is the focus of the project; ML work is split equally so each member owns features, a model and evaluation.
- Non-ML: `bagiicpp` owns mobile, `JovanObr` owns backend and CI.
- Work is planned in grilling sessions; each session produces a batch of GitHub Issues.

## Workflow

- The other teammate reviews; CI must pass; squash merge.
- Issues are sized ½–2 days, with assignee, area label (`ml`, `mobile`, `backend`, `infra`), priority (`P1`–`P3`), acceptance criteria and `blocked by #N` links.
- No fixed deadlines; ~10-week project.

## Conventions

- Python: uv (`pyproject.toml` at root), ruff, pytest.
- ML: exploration notebooks in `ml/notebooks/` are personal and never imported. Anything the other person depends on (loading, splitting, features, training) lives in `ml/*.py`.
- Raw data stays out of Git (`ml/data/` is ignored); document how to obtain it.
- Mobile: Expo + Expo Router, React Native Reusables (shadcn-style) with NativeWind.
- Money as integer EUR cents; rent is EUR/month excluding utilities and deposits.

## Decision log

| # | Decision | Why |
| --- | --- | --- |
| 1 | Coverage: Maribor first, Ljubljana if data supports it. One model with a city feature vs one per city is decided after data exploration. | Team's city; Ljubljana has more data. |
| 2 | Dataset is chosen by a split data-source spike (ETN rentals vs alternatives) against shared criteria: rows in coverage, rent definition, features, licence, recency. | GURS reports ETN rental data is sparse; don't commit blind. |
| 3 | API contract (`backend/schemas.py` ↔ `mobile/src/lib/api.ts`) is written after the dataset is chosen. Changing it needs a PR approved by both. | Model inputs depend on the data. |
| 4 | ML split by feature family + model family on a shared, fixed train/test split and metric (MAE EUR/month vs median baseline). | Equal ML ownership; no one waits on the other. |
| 5 | `documentation/` is course-facing; CONTEXT.md is what we work from. | One source of truth. |
| 6 | Dataset (closes 2): one pooled model on Germany immo_data + Poland apartments_rent_pl, with a `country` feature and equal total weight per country; Slovenian listings predicted as both countries and averaged. | Lowest #7 MAE (87 EUR vs 92 Germany alone, within noise on 30 listings) at no in-country cost, and keeps Poland's distance features. See `ml/data-sources.md` (#10). |
| 7 | Coverage is Maribor and Ljubljana (closes 1; the per-city question is closed by 6). | 30 validation listings per city (#16); every model beats the median baseline in both. |
| 8 | ML ownership: `JovanObr` owns production training and artifact, location features and prediction intervals; `bagiicpp` owns per-prediction explanation, building features and a second model family. | Equal ML split per decision 4. |
| 9 | The backend computes the whole Analysis (estimated rent, suitability score, location results) from one `POST /analyze` carrying the apartment and preferences. | One tested implementation; an Analysis stays one snapshot. |
| 10 | Backend is hosted on Render; `bagiicpp` owns the deploy. | Phone must reach the backend for the demo; balances load. |
| 11 | Theme (light, dark) and language (English, Slovenian) are Settings on their own page, kept on the phone. Both follow the phone until the student chooses. No accounts. | Students want to choose both inside the app; nothing needs a sign-in. |
| 12 | Students can fill in the apartment form from a listing picture, a screenshot or a camera photo; both ship whatever the recognition quality. Text recognition runs on our backend, which discards the picture; if it does not fit next to the API on Render's free plan, it gets its own free service. It only fills in the form: the student checks it, picks the location and starts the Analysis. Unread values stay empty. | Less typing; no outside service sees the picture, and a misread value never becomes an Analysis unseen. |
| 13 | From a listing picture only the form's facts are kept: no picture, description or photos, and never as training data. One picture at a time, chosen by the student; no portal is named in the app. | Portals forbid copying listings into another product (`ml/data-sources.md`). |
| 14 | Nearby services fall back to a stored OpenStreetMap extract for Maribor and Ljubljana (`backend/services.json`) when Overpass fails (closes the #59 question). Refresh it with `uv run python -m backend.services <overpass-url>`. | overpass-api.de is often at capacity; coverage is only two cities, so a stored extract removes the dependency. |
| 15 | Address search uses the Photon service hosted by OpenRouteService, with the `ORS_API_KEY` the backend already has. | photon.komoot.io refuses connections from Render (#95); this returns nearly the same results in the same format. |

## Open questions

- None yet.
