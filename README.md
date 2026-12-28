# roomzy.

**Smarter renting starts here.**

Roomzy is an ML-powered mobile application designed to help students make informed decisions when searching for rental apartments.

The application uses a custom-trained machine learning model to estimate rental prices based on historical market data and property characteristics. It also evaluates apartment locations, nearby amenities, and individual preferences to provide personalized apartment ratings.

## Key Features

- **ML-Powered Price Prediction** — Estimate rental prices using regression models trained on historical housing data.
- **Apartment Scoring** — Rate apartments from 0–10 based on affordability, location, size, and amenities.
- **Location Analysis** — Evaluate proximity to universities, public transport, grocery stores, and other essential services.
- **Apartment Comparison** — Save and compare multiple rental listings.
- **Fill In from a Picture** — Fill in the apartment form from a screenshot or a photo of a listing, then check the values.
- **English and Slovenian, Light and Dark** — Follow the phone, or choose in Settings.
- **Model Explainability** — Understand which factors influence predicted rental prices.

## Tech Stack

- **Mobile:** React Native, Expo, TypeScript
- **Backend:** Python, FastAPI
- **Machine Learning:** scikit-learn, SHAP
- **Text recognition:** Tesseract
- **Database:** SQLite
- **Maps & Geolocation:** OpenStreetMap APIs

## Project Status

Under development as part of the **RVIR 2026/2027** university course.

## Working Context

- [CONTEXT.md](CONTEXT.md): conventions, ownership and decision log. Source of truth; wins over `documentation/`.
- [GLOSSARY.md](GLOSSARY.md): domain terms.

## Documentation

These documents describe the first version as built; the wireframes are the initial prototype.

- [Project design and scope](documentation/PROJECT-DESIGN.md)
- [User scenarios](documentation/USER-SCENARIOS.md)
- [Screen wireframes and navigation](documentation/PROTOTYPE.md)
- [Architecture, API and ML overview](documentation/TECHNICAL-DESIGN.md)
- [Entity-relationship model](documentation/ER-MODEL.md)
- [Model card](documentation/MODEL-CARD.md)
- [Development plan and status](documentation/DEVELOPMENT-PLAN.md)
- [End-to-end check](documentation/E2E-CHECK.md)

## Design

The app has the "Painted beehives" look (#72), set in Familjen Grotesk. It replaced the first design, kept below: warm, calm and precise, with **Fraunces** for the numbers that matter (rent, suitability score), **Geist** for everything else and terracotta (`#B4532F`) for actions.

### Foundations: colour, typography, spacing

![Foundations](documentation/design/foundations.png)

- **Display** (score, titles): Fraunces SemiBold, 26-56 px.
- **Heading, body, label, numeric**: Geist, 11-22 px.
- Tokens map 1:1 to Tailwind / NativeWind and follow React Native Reusables (shadcn) naming.

### Core components

![Core components](documentation/design/components.png)

### Prototype screens

| Home | Result | Compare |
| --- | --- | --- |
| ![Home](documentation/design/screen-home.png) | ![Result](documentation/design/screen-result.png) | ![Compare](documentation/design/screen-compare.png) |

## Backend

Requires [uv](https://docs.astral.sh/uv/). From the repository root:

```bash
uv sync                                    # install dependencies
uv run uvicorn backend.main:app --reload   # serve the API at http://127.0.0.1:8000 (check /health)
uv run pytest                              # run the tests
```

Reading listing pictures needs [Tesseract](https://tesseract-ocr.github.io/) with the Slovenian model (`slv`) on the `PATH`; without it `POST /listing-picture` answers 503. The `Dockerfile` installs it.

Provider answers (Photon, Overpass, OpenRouteService) are cached in memory, `POST /analyze` spends about 15 s at most on them, and each client may send 10 analyses, 60 address searches and 6 listing pictures a minute (429 above that). When Overpass fails, nearby services come from a stored OpenStreetMap extract of the two cities (`backend/services.json`). OpenRouteService's free matrix quota, 500 requests a day, is the tightest limit: one Analysis uses up to two.

Address search and travel times need a free [OpenRouteService](https://openrouteservice.org/dev/#/signup) key in the `ORS_API_KEY` environment variable; without it `GET /geocode` answers 503 and `POST /analyze` reports travel times as `provider_unavailable`.

### Deployment

The API runs on [Render](https://render.com) from `main`, built from the `Dockerfile` and configured by the `render.yaml` blueprint. At startup it downloads the model artifact from the GitHub Release in `ROOMZY_MODEL` (see `ml/README.md`); to deploy a new model, change that URL in `render.yaml`. `ORS_API_KEY` is a secret set in the Render dashboard. Render checks `/health`.

Deployed at: https://roomzy-epr9.onrender.com (free instance: the first request after it has been idle can take about a minute)

Check a deployment with `uv run python -m backend.smoke` (see [documentation/E2E-CHECK.md](documentation/E2E-CHECK.md)).

The mobile app reads the API address from `EXPO_PUBLIC_API_URL` (for example in `mobile/.env.local`, which Git ignores): set it to the deployed URL.

## Goal

Build an end-to-end machine learning system covering data collection, preprocessing, feature engineering, model training, evaluation, and deployment through a mobile application.
