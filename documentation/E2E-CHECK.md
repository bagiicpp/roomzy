# End-to-end check (issue #27)

Proves the whole journey works against the deployed backend, https://roomzy-epr9.onrender.com. Two parts: an automated smoke script for the API, and a journey checklist run by hand on a phone.

## Smoke script

```
uv run python -m backend.smoke                 # the Render deployment
uv run python -m backend.smoke http://127.0.0.1:8000   # a local server
```

It wakes the server (the free instance can take about a minute), then checks:

- `GET /health` answers `ok`.
- `GET /model` serves the model version `render.yaml` points at.
- `POST /analyze` on two validation listings per city (one with a destination): the response matches the contract, the estimated rent is 5–40 EUR/m², the explanation adds up to it, the likely range (if any) contains it, there is a suitability score and nearby services, and travel times when a destination is set.
- `POST /analyze` in Celje: `outside_coverage`.
- `GET /geocode` finds Koroška cesta 46 in Maribor, with the attribution header.
- `POST /listing-picture` reads the made-up listing in `backend/smoke_listing_picture.jpg`: 650 EUR, 45.5 m², 2 rooms.

It prints one PASS/FAIL line per check and exits 1 if any fails. It sends 5 analyses and 1 picture, so wait a minute between two runs or the second hits the rate limit of 10 a minute (#39). Its logic is tested offline in `backend/tests/test_smoke.py`; CI never calls the deployment.

### Results

| Date | Deployed model | Result |
| --- | --- | --- |
| 2026-12-14 | pooled-2026-12-08 | 2 of 8 pass. See below. |
| 2026-12-23 | pooled-2026-12-22 | 8 of 8 pass, including the likely range and geocode. |
| 2026-12-29 | pooled-2026-12-22 | 9 of 9 pass, including the new listing picture check. |

Run 2026-12-14, before this branch was merged:

- **health, model: pass.**
- **All five `/analyze` checks fail**: the deployed API has no `explanation` field, so it runs code from before PR #52 (#33) although `main` has it. Render is not deploying the latest `main`, or its last build failed.
- Nearby services come back `provider_unavailable`, so Overpass calls fail from Render.
- **geocode fails**: `/geocode` answers 503 `geocoder_unavailable`, so Photon calls fail from Render too.

The provider failures may be caused by the free providers refusing Render's shared addresses or requests without an identifying User-Agent; not confirmed, Render's logs would tell.

Run 2026-12-23, after Render deployed `main` again (#58), the model release with the likely range (#32, PR #94), the stored nearby-services fallback (#59) and address search through OpenRouteService's Photon (#95): all 8 checks pass.

## Journey checklist (on a phone)

Run with the app pointing at the deployment (`EXPO_PUBLIC_API_URL`). Record each step as pass or fail, with a note on anything odd.

| # | Step | Expected | Result |
| --- | --- | --- | --- |
| 1 | First launch | Welcome screen with the preferences, without the tab bar; it can be skipped | |
| 2 | Set preferences: budget, target size, destination (FERI), two amenities, a changed weight | Saved; shown again after closing the app | |
| 3 | Analyze: search an address in Maribor, move the pin, fill in the form | Draft kept if the app is closed mid-way | |
| 4 | Get the Analysis | Estimated rent with its likely range, explanation, suitability score, travel times, nearby services, attribution | |
| 5 | Save it | Appears in Saved | |
| 6 | Analyze and save a second apartment in Ljubljana | Appears in Saved | |
| 7 | Compare the two | Side by side, same numbers as their results | |
| 8 | Change a preference | Saved Analyses marked outdated; re-analyze updates them | |
| 9 | An address outside Maribor and Ljubljana | No estimated rent, explained; the rest of the Analysis still shown | |
| 10 | Airplane mode, then analyze | A clear failure state with retry; saved Analyses still open offline | |
| 11 | Airplane mode off, retry | The Analysis arrives | |
| 12 | Phone in Slovenian | All screens in Slovenian | |
| 13 | Settings (gear on Home): theme dark, light, same as phone | Every screen changes at once; the choice is kept after closing the app | |
| 14 | Settings: language Slovenian, English, same as phone | Every screen changes at once, a half-filled form keeps its content; the choice is kept after closing the app | |
| 15 | Preferences tab: from the tab bar and from the card on Home; change and save | The same saved preferences; the tab says they are saved | |
| 16 | Analyze: fill in from a screenshot of a listing | Only empty fields filled and marked; the address only in the search; no location chosen, nothing analyzed | |
| 17 | The same with a camera photo of a listing on a screen | As in 16 | |
| 18 | Refuse the camera, then try to take a photo | A message, and a screenshot can still be chosen; if the phone won't ask again, a button to its settings | |
| 19 | A second picture on a partly filled form | Typed and already filled values stay; only empty fields are filled | |

Run details: date, phone and OS, app build, model version from `/model`.

### Limitations

- The free Render instance sleeps when idle: the first request can take about a minute.
- OpenRouteService's free quota is 500 matrix requests a day, two per Analysis; above it travel times are unavailable until the quota resets.
- Each phone may send 10 analyses and 60 address searches a minute (#39), and 6 listing pictures.
- Steps 16 to 19 need a deployment that has `POST /listing-picture`.
