"""Issue #37: where is the estimated rent unreliable? Errors split by segment.

Two sources, scored the same way:
- In-country test sets: the pooled production setup fit on the 80/20 train split
  (seed 42), as in ml/combined.py and ml/second_model.py.
- Validation listings: the production artifact in artifacts/ (ml/README.md).

Segments: city, size, rooms, building age and floor; in the test sets, the
TOP_CITIES cities with the most rows each, the rest pooled as "other cities"; bin edges are fixed here,
before looking at results. A segment is "clearly worse" when the bootstrap 95 %
CI of its MAPE lies above the whole set's MAPE and its MAPE is at least
MIN_RELATIVE_GAP above it (with 50k test rows even a 0.5-point gap is
"significant", but not worth acting on). MAPE, not MAE, because rent
grows with size, so a segment of big flats always has a bigger MAE. Needs both
datasets in place (see ml/germany.py and ml/poland.py). Run:

    uv run python -m ml.errors
"""

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml import evaluate, poland, train
from ml.combined import SINGLE, fit_pooled, pooled_features
from ml.poland import SEED, TEST_SIZE

SIZE_EDGES = [35, 50, 70]  # m2: under 35, 35-50, 50-70, 70+
SIZE_LABELS = ["<35 m2", "35-50 m2", "50-70 m2", "70+ m2"]
AGE_EDGES = [1960, 1990, 2010]  # year built
AGE_LABELS = ["before 1960", "1960-89", "1990-2009", "2010+"]
UNKNOWN = "unknown"
TOP_CITIES = 10  # Germany has 419 cities; Poland 15
OTHER_CITIES = "other cities"
MIN_ROWS = 8  # fewer rows than this: reported, never called clearly worse
MIN_RELATIVE_GAP = 0.1  # clearly worse needs MAPE >= 1.1 x the overall MAPE
BOOTSTRAP_RESAMPLES = 2_000


def bins(values: pd.Series, edges: list[float], labels: list[str]) -> pd.Series:
    """Label each value by the bin it falls in; NaN becomes UNKNOWN."""
    index = np.digitize(values.fillna(-np.inf), edges)
    return pd.Series(
        np.where(values.isna(), UNKNOWN, np.array(labels)[index]), index=values.index
    )


def segments(x: pd.DataFrame) -> pd.DataFrame:
    """Segment labels for a frame in the pooled feature columns.

    Placeholder years and floors (the Germany data has 999 and 2090) count as
    unknown, as in ml/building.py.
    """
    year = x["buildYear"].where(x["buildYear"].between(1800, 2025))
    floor = x["floor"].where(x["floor"] <= 60)
    rooms = x["rooms"].where(x["rooms"].between(1, 20))
    return pd.DataFrame(
        {
            "size": bins(x["squareMeters"], SIZE_EDGES, SIZE_LABELS),
            "rooms": bins(rooms, [2, 3, 4], ["1", "2", "3", "4+"]),
            "building age": bins(year, AGE_EDGES, AGE_LABELS),
            "floor": bins(floor, [1, 4], ["ground", "1-3", "4+"]),
        },
        index=x.index,
    )


def city_labels(cities: pd.Series, top: int = TOP_CITIES) -> pd.Series:
    """The city for the `top` cities with the most rows, OTHER_CITIES for the rest."""
    largest = cities.value_counts().index[:top]
    return cities.where(cities.isin(largest), OTHER_CITIES)


def mape_ci(ape: np.ndarray, seed: int = SEED) -> tuple[float, float]:
    """Bootstrap 95 % CI of the mean absolute percentage error."""
    rng = np.random.default_rng(seed)
    means = np.array(
        [
            ape[rng.integers(0, len(ape), len(ape))].mean()
            for _ in range(BOOTSTRAP_RESAMPLES)
        ]
    )
    return float(np.percentile(means, 2.5)), float(np.percentile(means, 97.5))


def by_segment(
    labels: pd.DataFrame, estimate: np.ndarray, actual: np.ndarray
) -> pd.DataFrame:
    """One row per segment: n, MAE, MAPE with its CI, bias, and clearly worse."""
    error = estimate - actual
    ape = np.abs(error) / actual
    overall = ape.mean()
    rows = []
    for column in labels.columns:
        for value, index in labels.groupby(column).indices.items():
            low, high = mape_ci(ape[index])
            rows.append(
                {
                    "split": column,
                    "segment": value,
                    "n": len(index),
                    "mae": np.abs(error[index]).mean(),
                    "mape": ape[index].mean(),
                    "mape_low": low,
                    "mape_high": high,
                    # positive: the model estimates too high
                    "bias": error[index].mean(),
                    "clearly_worse": len(index) >= MIN_ROWS
                    and low > overall
                    and ape[index].mean() >= (1 + MIN_RELATIVE_GAP) * overall,
                }
            )
    return pd.DataFrame(rows)


def listing_features(listings: list[dict[str, str]]) -> pd.DataFrame:
    """The validation listings in the pooled feature columns (country unused)."""
    return pooled_features(SINGLE["PL"].slovenian_features(listings), "PL")


def report(name: str, table: pd.DataFrame, overall_mape: float, unit: str) -> None:
    print(f"\n{name}: overall MAPE {overall_mape:.1%}")
    for _, r in table.iterrows():
        flag = "  CLEARLY WORSE" if r["clearly_worse"] else ""
        print(
            f"  {r['split']:12s} {r['segment']:12s} n={r['n']:6d}"
            f" MAE {r['mae']:6.0f} {unit} MAPE {r['mape']:6.1%}"
            f" [{r['mape_low']:.1%}, {r['mape_high']:.1%}]"
            f" bias {r['bias']:+6.0f}{flag}"
        )


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    model, medians = fit_pooled({c: s[0] for c, s in split.items()}, train.PARAMS)
    units = {"DE": "EUR", "PL": "PLN"}
    for c, (_, test) in split.items():
        test = test[test["city"].isin(medians[c].index)]  # as in score_pooled
        x = pooled_features(SINGLE[c].features(test), c)
        estimate = poland.to_rent(model.predict(x), test, medians[c])
        actual = test["price"].to_numpy()
        labels = segments(x)
        labels.insert(0, "city", city_labels(test["city"]))
        table = by_segment(labels, estimate, actual)
        report(
            f"{c} test set",
            table,
            np.mean(np.abs(estimate - actual) / actual),
            units[c],
        )

    artifact, metadata = train.load()
    listings = evaluate.load_listings()
    estimate = train.estimate_rent_eur(artifact, listings)
    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    labels = segments(listing_features(listings))
    labels.insert(0, "city", [x["city"] for x in listings])
    table = by_segment(labels, estimate, actual)
    report(
        f"Validation listings, {metadata['model_version']}",
        table,
        np.mean(np.abs(estimate - actual) / actual),
        "EUR",
    )


if __name__ == "__main__":
    main()
