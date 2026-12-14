"""Issue #20: train the production rent model and save it as an artifact.

Setup from CONTEXT.md decision 6: one pooled model on all Germany + Poland rows
(ml/combined.py), comparison-run default settings. Needs both datasets in place
(see ml/germany.py and ml/poland.py). Run:

    uv run python -m ml.train

Writes `artifacts/rent_model.joblib` (the fitted model),
`artifacts/rent_interval.joblib` (the likely-range quantile models, #32) and
`artifacts/rent_model.json` (metadata). See ml/README.md for publishing and
downloading the artifact.
"""

import json
from datetime import date
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn

from ml import evaluate
from ml.combined import (
    COUNTRY,
    POOLED_FEATURES,
    QUANTILES,
    SINGLE,
    fit_interval,
    fit_pooled,
    ordered_interval,
    pooled_relative,
    slovenian_rent,
)

ARTIFACT_DIR = Path(__file__).parent.parent / "artifacts"
MODEL_FILE = "rent_model.joblib"
METADATA_FILE = "rent_model.json"
INTERVAL_FILE = "rent_interval.joblib"
PARAMS: dict = {}  # comparison run: HistGradientBoostingRegressor defaults


def train(data: dict[str, pd.DataFrame]):
    """Fit the pooled model on all cleaned rows of each country."""
    model, _ = fit_pooled(data, PARAMS)
    return model


def estimate_rent_eur(model, listings: list[dict[str, str]]) -> np.ndarray:
    """Estimated rent (EUR/month) for listings in the #7 CSV format."""
    return slovenian_rent(pooled_relative(model, listings), listings)


def estimate_interval_eur(
    interval: dict, model, listings: list[dict[str, str]]
) -> tuple[np.ndarray, np.ndarray]:
    """Likely range (EUR/month) for listings in the #7 CSV format, around `model`."""
    low, high = (estimate_rent_eur(interval[q], listings) for q in QUANTILES)
    return ordered_interval(low, estimate_rent_eur(model, listings), high)


def interval_scores(interval: dict, model, listings: list[dict[str, str]]) -> dict:
    """Share of validation listings whose rent falls inside the likely range."""
    low, high = estimate_interval_eur(interval, model, listings)
    actual = [int(x["asking_rent_cents"]) / 100 for x in listings]
    return {
        "quantiles": list(QUANTILES),
        "validation_coverage": evaluate.interval_coverage(actual, low, high),
    }


def validation_scores(model, listings: list[dict[str, str]]) -> dict:
    """Validation MAE overall and per city, with the median baseline."""
    estimate = estimate_rent_eur(model, listings)
    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    return {
        "n": len(listings),
        "mae_eur": float(np.mean(np.abs(estimate - actual))),
        "per_city": evaluate.score(listings, list(estimate)),
    }


def save(
    model, metadata: dict, directory: Path = ARTIFACT_DIR, interval: dict | None = None
) -> None:
    directory.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, directory / MODEL_FILE)
    if interval is not None:
        joblib.dump(interval, directory / INTERVAL_FILE)
    (directory / METADATA_FILE).write_text(
        json.dumps(metadata, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )


def load(directory: Path = ARTIFACT_DIR) -> tuple:
    """The saved model and its metadata."""
    model = joblib.load(directory / MODEL_FILE)
    metadata = json.loads((directory / METADATA_FILE).read_text(encoding="utf-8"))
    return model, metadata


def load_interval(directory: Path = ARTIFACT_DIR) -> dict | None:
    """The saved quantile models, or None for an artifact from before #32."""
    path = directory / INTERVAL_FILE
    return joblib.load(path) if path.exists() else None


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    model = train(data)
    interval = fit_interval(data)
    listings = evaluate.load_listings()
    scores = validation_scores(model, listings)
    today = date.today().isoformat()
    metadata = {
        "model_version": f"pooled-{today}",
        "trained_on": today,
        "setup": "pooled Germany + Poland, HistGradientBoostingRegressor defaults"
        " (CONTEXT.md decision 6)",
        "features": POOLED_FEATURES,
        "country_codes": COUNTRY,
        "target": "rent per m2 relative to the city median per m2",
        "city_median_eur_per_m2": evaluate.CITY_MEDIAN_EUR_PER_M2,
        "rows": {c: len(df) for c, df in data.items()},
        "validation": scores,
        "interval": interval_scores(interval, model, listings),
        "scikit_learn_version": sklearn.__version__,
    }
    save(model, metadata, interval=interval)
    print(f"saved {metadata['model_version']} to {ARTIFACT_DIR}")
    print(f"rows: {metadata['rows']}")
    print(f"validation MAE {scores['mae_eur']:.0f} EUR/month on {scores['n']} listings")
    print(
        f"likely range covers {metadata['interval']['validation_coverage']:.0%}"
        " of validation listings"
    )
    for city, r in scores["per_city"].items():
        print(
            f"  {city:10s} n={r['n']:2d} MAE {r['mae_eur']:.0f} (MAPE {r['mape']:.1%})"
            f" vs baseline {r['baseline_mae_eur']:.0f}"
        )


if __name__ == "__main__":
    main()
