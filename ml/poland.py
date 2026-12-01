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

from ml import evaluate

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

# Reference points (lat, lon) for the distance features of the Slovenian
# listings, geocoded from the GURS address register (house numbers).
CITY_CENTRES = {
    "Maribor": (46.557458, 15.644248),  # Glavni trg 1
    "Ljubljana": (46.051366, 14.505633),  # Prešernov trg 1
}
# Faculty buildings of the city's university (UM, UL), from their statutes.
COLLEGES = {
    "Maribor": [
        (46.562063, 15.623446),  # Koroška cesta 46 (FERI)
        (46.561018, 15.633451),  # Smetanova ulica 17 (FS, FGPA, FKKT)
        (46.562346, 15.653332),  # Razlagova ulica 14 (EPF)
        (46.563625, 15.624103),  # Koroška cesta 160 (FF, PEF, FNM)
        (46.562785, 15.644167),  # Mladinska ulica 9 (PF)
        (46.554897, 15.646904),  # Taborska ulica 8 (MF)
    ],
    "Ljubljana": [
        (46.050381, 14.468477),  # Večna pot 113 (FRI, FKKT)
        (46.049365, 14.474586),  # Jamnikarjeva ulica 101 (BF)
        (46.074227, 14.513664),  # Kardeljeva ploščad 5 (FDV)
        (46.073933, 14.516819),  # Kardeljeva ploščad 17 (EF)
        (46.047557, 14.496609),  # Aškerčeva cesta 2 (FF)
        (46.042559, 14.489535),  # Jadranska ulica 19 (FMF)
        (46.050916, 14.518159),  # Vrazov trg 2 (MF)
    ],
}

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


def distance_km(lat: float, lon: float, point: tuple[float, float]) -> float:
    """Great-circle distance in km."""
    lat1, lon1, lat2, lon2 = map(np.radians, (lat, lon, *point))
    a = (
        np.sin((lat2 - lat1) / 2) ** 2
        + np.cos(lat1) * np.cos(lat2) * np.sin((lon2 - lon1) / 2) ** 2
    )
    return float(6371 * 2 * np.arcsin(np.sqrt(a)))


def slovenian_features(listings: list[dict[str, str]]) -> pd.DataFrame:
    """The #7 listings in the Poland feature columns; unknown values are NaN."""

    def num(value: str) -> float:
        return float(value) if value else np.nan

    rows = []
    for listing in listings:
        lat, lon, city = num(listing["lat"]), num(listing["lon"]), listing["city"]
        floor = num(listing["floor"])
        rows.append(
            {
                "squareMeters": num(listing["size_m2"]),
                "rooms": num(listing["rooms"]),
                "floor": np.nan if floor == 0 else floor,
                "floorCount": num(listing["building_floors"]),
                "buildYear": num(listing["year_built"]),
                "hasBalcony": listing["balcony"],
                "hasElevator": listing["lift"],
                "centreDistance": distance_km(lat, lon, CITY_CENTRES[city]),
                "collegeDistance": min(
                    distance_km(lat, lon, college) for college in COLLEGES[city]
                ),
            }
        )
    return features(pd.DataFrame(rows, columns=FEATURES))


def score_slovenia(model, listings: list[dict[str, str]]) -> dict:
    """Score a fitted model on the #7 listings with the shared scoring."""
    x = slovenian_features(listings)
    medians = x.index.map(
        lambda i: evaluate.CITY_MEDIAN_EUR_PER_M2[listings[i]["city"]]
    )
    estimate = model.predict(x) * medians.to_numpy() * x["squareMeters"].to_numpy()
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
