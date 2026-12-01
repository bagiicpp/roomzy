"""Data spike #9: rent model trained on apartment-prices-in-poland.

Data: https://www.kaggle.com/datasets/krzysztofjamroz/apartment-prices-in-poland
Download the dataset and put the eight `apartments_rent_pl_YYYY_MM.csv` files
(2023_11 to 2024_06) in `ml/data/poland/` (git-ignored). Then run:

    uv run python -m ml.poland

The model predicts rent per m2 relative to the median rent per m2 of the
listing's city, which also removes the PLN/EUR difference. Estimated rent =
relative x city median per m2 x size.
"""

from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import KFold, train_test_split

DATA_DIR = Path(__file__).parent / "data" / "poland"
SEED = 42  # shared with the Germany spike (#8)
TEST_SIZE = 0.2
MIN_RELATIVE_PRICE = 0.4  # listings below 40 % of their city median are errors

# Poland columns that map to the Slovenian validation listings (#7).
FEATURES = [
    "squareMeters",  # size_m2
    "rooms",  # rooms
    "floor",  # floor (ground floor is missing in this dataset)
    "floorCount",  # building_floors
    "buildYear",  # year_built
    "hasBalcony",  # balcony
    "hasElevator",  # lift
    "centreDistance",  # km to city centre, from lat/lon
    "collegeDistance",  # km to nearest college, from lat/lon
]

BEST_EFFORT_CANDIDATES = {
    "hgb_default": {},
    "hgb_slow_more_trees": {"learning_rate": 0.05, "max_iter": 400},
    "hgb_absolute_error": {"loss": "absolute_error", "max_iter": 400},
    "hgb_deeper": {"learning_rate": 0.05, "max_iter": 400, "max_leaf_nodes": 63},
    "hgb_regularized": {
        "learning_rate": 0.05,
        "max_iter": 400,
        "min_samples_leaf": 50,
        "l2_regularization": 1.0,
    },
}


def load_rent(data_dir: Path = DATA_DIR) -> pd.DataFrame:
    """Merge the monthly rent files; keep each listing once, at its latest month."""
    files = sorted(data_dir.glob("apartments_rent_pl_*.csv"))
    if not files:
        raise FileNotFoundError(f"no apartments_rent_pl_*.csv files in {data_dir}")
    months = [pd.read_csv(f).assign(month=f.stem[-7:]) for f in files]
    merged = pd.concat(months, ignore_index=True)
    return merged.sort_values("month").drop_duplicates("id", keep="last")


def clean(df: pd.DataFrame) -> pd.DataFrame:
    """Drop listings priced far below their city median (data errors)."""
    price_per_m2 = df["price"] / df["squareMeters"]
    city_median = price_per_m2.groupby(df["city"]).transform("median")
    return df[price_per_m2 >= MIN_RELATIVE_PRICE * city_median].copy()


def features(df: pd.DataFrame) -> pd.DataFrame:
    x = df[FEATURES].copy()
    for col in ("hasBalcony", "hasElevator"):
        x[col] = x[col].map({"yes": 1.0, "no": 0.0})
    return x


def city_medians(df: pd.DataFrame) -> pd.Series:
    """Median rent per m2 by city."""
    return (df["price"] / df["squareMeters"]).groupby(df["city"]).median()


def relative_target(df: pd.DataFrame, medians: pd.Series) -> pd.Series:
    return df["price"] / df["squareMeters"] / df["city"].map(medians)


def to_rent(relative: np.ndarray, df: pd.DataFrame, medians: pd.Series) -> np.ndarray:
    return relative * df["city"].map(medians).to_numpy() * df["squareMeters"].to_numpy()


def fit_and_score(train: pd.DataFrame, test: pd.DataFrame, params: dict) -> dict:
    """Fit on train (medians from train only) and score rent on test."""
    medians = city_medians(train)
    model = HistGradientBoostingRegressor(random_state=SEED, **params)
    model.fit(features(train), relative_target(train, medians))
    estimate = to_rent(model.predict(features(test)), test, medians)
    baseline = to_rent(np.ones(len(test)), test, medians)
    actual = test["price"].to_numpy()
    return {
        "model": model,
        "medians": medians,
        "mae": float(np.mean(np.abs(estimate - actual))),
        "mape": float(np.mean(np.abs(estimate - actual) / actual)),
        "baseline_mae": float(np.mean(np.abs(baseline - actual))),
        "baseline_mape": float(np.mean(np.abs(baseline - actual) / actual)),
    }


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
        f"  test MAE {comparison['mae']:.0f} PLN/month (MAPE {comparison['mape']:.1%})"
        f" vs median baseline {comparison['baseline_mae']:.0f} PLN/month"
        f" (MAPE {comparison['baseline_mape']:.1%})"
    )

    print("\nBest-effort run, 5-fold CV on the training set (rent MAE, PLN/month):")
    cv = {name: cross_validate(train, p) for name, p in BEST_EFFORT_CANDIDATES.items()}
    for name, mae in cv.items():
        print(f"  {name:22s} {mae:.0f}")
    chosen = min(cv, key=cv.get)
    best = fit_and_score(train, test, BEST_EFFORT_CANDIDATES[chosen])
    print(
        f"  chosen: {chosen}; test MAE {best['mae']:.0f} PLN/month"
        f" (MAPE {best['mape']:.1%})"
    )


if __name__ == "__main__":
    main()
