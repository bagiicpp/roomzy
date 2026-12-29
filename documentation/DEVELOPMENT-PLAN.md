# Roomzy: Development Plan and Status

Status on 2026-12-29. [CONTEXT.md](../CONTEXT.md) holds ownership, workflow and decisions and wins over this document; the [GitHub Issues](https://github.com/bagiicpp/roomzy/issues) hold the tasks, assignees and acceptance criteria.

There are no fixed deadlines; this is a ~10-week project.

## Milestones

| Milestone | Issues | Status |
| --- | --- | --- |
| Foundations: shared context, CI, backend and mobile skeletons | #1, #2, #5, #6 | Done |
| Data: source search, Germany and Poland models, pooled model | #3, #4, #7, #8, #9, #10 | Done |
| M1 Contracts: API contract, production model | #19, #20 | Done |
| M2 Backend core: inference, suitability score, geocoding | #21, #22, #23 | Done |
| M3 Hosting on Render | #24 | Done |
| M4 Entry UX | #25 | Done |
| M5 First complete Analysis | #26, #27 | Result screen done; the smoke script passes, the phone checklist is open |
| M6 Location precision: travel times, nearby services | #28, #29 | Done |
| M7 Saved and Compare | #30, #31 | Done |
| M8 ML depth I: likely range, explanation | #32, #33 | Done; the model with the range is deployed (#32 is not closed yet) |
| M9 ML depth II: features, second model, error analysis | #34, #35, #36, #37 | Done; no model change adopted |
| M10 Polish and deliverables | #38, #39, #40, #71–#83 | Demo video open |
| Settings and listing pictures | #85: #86–#93 | Built and deployed; reading made-up pictures on Render takes about 3 s; not measured on real pictures (#89, #93) or checked on a phone |

## Still open

- **#16:** 40 more validation listings, collected by hand, to reach 100.
- **#27:** run the phone checklist in [E2E-CHECK.md](E2E-CHECK.md).
- **#68:** re-test the city medians and centre distance once there are 100 listings.
- **#86–#88, #92:** check Settings, the Preferences tab and filling in from a picture on a phone.
- **#89:** Render's memory graph while reading, and timings on real pictures.
- **#93:** run `uv run python -m backend.picture_quality` on about 40 real listing pictures (never committed) and document the totals.
- **#40:** record the demo video.

## Repository structure

```text
roomzy/
  CONTEXT.md, GLOSSARY.md   # Decisions, conventions and terms (source of truth)
  documentation/            # Course-facing documents
  mobile/                   # React Native / Expo application
  backend/                  # FastAPI service
  ml/                       # Data preparation, training, evaluation, findings
  artifacts/                # Trained model (not in Git, published as a GitHub Release)
  .github/workflows/ci.yml  # Checks
  Dockerfile, render.yaml   # Deployment
```

Raw datasets, secrets and model artifacts stay out of Git; `ml/README.md` and `ml/data-sources.md` say how to obtain them.

## Checks

GitHub Actions runs on every pull request and on pushes to `main`: `ruff check` and `pytest` for Python, type checking and lint for the mobile app. A pull request needs a review by the other team member and passing checks, and is squash-merged. CI never trains the full model or calls live providers; the deployment is checked separately with `python -m backend.smoke`.
