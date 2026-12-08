"""Data spike #8: rent model trained on immo_data (apartment rental offers in Germany).

Data: https://www.kaggle.com/datasets/corrieaar/apartment-rental-offers-in-germany
Download the dataset and put `immo_data.csv` in `ml/data/germany/` (git-ignored).
Then run:

    uv run python -m ml.germany

Columns are renamed on load to the names used in ml/poland.py, so its target
helpers are reused and both datasets share column names. The model predicts
rent per m2 relative to the median rent per m2 of the listing's city (`regio2`).
Estimated rent = relative x city median per m2 x size.
"""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import KFold, train_test_split

from ml import evaluate, poland
from ml.poland import BEST_EFFORT_CANDIDATES, SEED, TEST_SIZE

DATA_CSV = Path(__file__).parent / "data" / "germany" / "immo_data.csv"
MAX_RELATIVE_PRICE = 4.0  # listings above 4x their city median are errors

# immo_data column -> shared column name (ml/poland.py), with the #7 column.
COLUMNS = {
    "baseRent": "price",  # asking_rent_cents; excludes the service charge
    "livingSpace": "squareMeters",  # size_m2
    "regio2": "city",
    "noRooms": "rooms",  # rooms
    "floor": "floor",  # floor (ground floor is 0, as in #7)
    "numberOfFloors": "floorCount",  # building_floors
    "yearConstructed": "buildYear",  # year_built
    "balcony": "hasBalcony",  # balcony
    "lift": "hasElevator",  # lift
}
# No location features: the dataset has postcodes only, no coordinates.
FEATURES = [
    "squareMeters",
    "rooms",
    "floor",
    "floorCount",
    "buildYear",
    "hasBalcony",
    "hasElevator",
]


def load_rent(path: Path = DATA_CSV) -> pd.DataFrame:
    """Read the needed columns, keep each `scoutId` once, rename to shared names."""
    df = pd.read_csv(path, usecols=["scoutId", *COLUMNS])
    return df.drop_duplicates("scoutId").rename(columns=COLUMNS)


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Drop listings without a positive rent and size, or far off their city median."""
    df = df[(df["price"] > 0) & (df["squareMeters"] > 0)]
    df = poland.clean(df)  # below 40 % of the city median
    relative = poland.relative_target(df, poland.city_medians(df))
    return df[relative <= MAX_RELATIVE_PRICE].copy()


def features(df: pd.DataFrame) -> pd.DataFrame:
    return df[FEATURES].astype(float)


def fit_and_score(train: pd.DataFrame, test: pd.DataFrame, params: dict) -> dict:
    """Fit on train (medians from train only) and score rent on test."""
    medians = poland.city_medians(train)
    model = HistGradientBoostingRegressor(random_state=SEED, **params)
    model.fit(features(train), poland.relative_target(train, medians))
    # shortcut: a test city missing from train has no median; with 419 cities
    # and an 80/20 split, drop those few rows rather than impute a median.
    test = test[test["city"].isin(medians.index)]
    estimate = poland.to_rent(model.predict(features(test)), test, medians)
    baseline = poland.to_rent(np.ones(len(test)), test, medians)
    actual = test["price"].to_numpy()
    return {
        "model": model,
        "mae": float(np.mean(np.abs(estimate - actual))),
        "mape": float(np.mean(np.abs(estimate - actual) / actual)),
        "baseline_mae": float(np.mean(np.abs(baseline - actual))),
        "baseline_mape": float(np.mean(np.abs(baseline - actual) / actual)),
    }


def slovenian_features(listings: list[dict[str, str]]) -> pd.DataFrame:
    """The #7 listings in the Germany feature columns; unknown values are NaN."""

    def num(value: str) -> float:
        return float(value) if value else np.nan

    def yes_no(value: str) -> float:
        return {"yes": 1.0, "no": 0.0}.get(value, np.nan)

    rows = [
        {
            "squareMeters": num(listing["size_m2"]),
            "rooms": num(listing["rooms"]),
            "floor": num(listing["floor"]),
            "floorCount": num(listing["building_floors"]),
            "buildYear": num(listing["year_built"]),
            "hasBalcony": yes_no(listing["balcony"]),
            "hasElevator": yes_no(listing["lift"]),
        }
        for listing in listings
    ]
    return features(pd.DataFrame(rows, columns=FEATURES))


def score_slovenia(model, listings: list[dict[str, str]]) -> dict:
    """Score a fitted model on the #7 listings with the shared scoring."""
    x = slovenian_features(listings)
    medians = np.array(
        [evaluate.CITY_MEDIAN_EUR_PER_M2[listing["city"]] for listing in listings]
    )
    estimate = model.predict(x) * medians * x["squareMeters"].to_numpy()
    return evaluate.score(listings, list(estimate))


def cross_validate(train: pd.DataFrame, params: dict, folds: int = 5) -> float:
    """Mean rent MAE over K folds of the training set."""
    kfold = KFold(n_splits=folds, shuffle=True, random_state=SEED)
    maes = [
        fit_and_score(train.iloc[fit], train.iloc[val], params)["mae"]
        for fit, val in kfold.split(train)
    ]
    return float(np.mean(maes))


def main() -> None:
    raw = load_rent()
    df = clean(raw)
    train, test = train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
    print(f"listings: {len(raw)} unique, {len(df)} after cleaning")
    print(f"train {len(train)}, test {len(test)}, seed {SEED}")

    comparison = fit_and_score(train, test, {})
    print("\nComparison run (HistGradientBoostingRegressor, defaults):")
    print(
        f"  test MAE {comparison['mae']:.0f} EUR/month (MAPE {comparison['mape']:.1%})"
        f" vs median baseline {comparison['baseline_mae']:.0f} EUR/month"
        f" (MAPE {comparison['baseline_mape']:.1%})"
    )

    print("\nBest-effort run, 5-fold CV on the training set (rent MAE, EUR/month):")
    cv = {name: cross_validate(train, p) for name, p in BEST_EFFORT_CANDIDATES.items()}
    for name, mae in cv.items():
        print(f"  {name:22s} {mae:.0f}")
    chosen = min(cv, key=cv.get)
    best = fit_and_score(train, test, BEST_EFFORT_CANDIDATES[chosen])
    print(
        f"  chosen: {chosen}; test MAE {best['mae']:.0f} EUR/month"
        f" (MAPE {best['mape']:.1%})"
    )

    listings = evaluate.load_listings()
    print(f"\nSlovenian validation listings (#7), {len(listings)} listings, EUR/month:")
    for name, run in (("comparison", comparison), ("best effort", best)):
        for city, r in score_slovenia(run["model"], listings).items():
            print(
                f"  {name:12s} {city:10s} n={r['n']:2d}"
                f" MAE {r['mae_eur']:.0f} (MAPE {r['mape']:.1%})"
                f" vs baseline {r['baseline_mae_eur']:.0f}"
                f" (MAPE {r['baseline_mape']:.1%})"
            )


if __name__ == "__main__":
    main()
