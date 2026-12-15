"""Issue #32: how honest is the estimated rent's likely range?

The interval comes from two quantile models (combined.QUANTILES) on the pooled
setup (combined.fit_interval). This script fits them and the point model on the
80/20 train split (seed 42) and reports how often the actual rent falls inside
the interval on the in-country test sets and the validation listings. Needs
both datasets in place (see ml/germany.py and ml/poland.py). Run:

    uv run python -m ml.interval
"""

import numpy as np
from sklearn.model_selection import train_test_split

from ml import evaluate, poland
from ml.combined import (
    QUANTILES,
    SINGLE,
    fit_interval,
    fit_pooled,
    ordered_interval,
    pooled_features,
)
from ml.poland import SEED, TEST_SIZE
from ml.train import PARAMS, estimate_rent_eur


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    train = {c: s[0] for c, s in split.items()}
    test = {c: s[1] for c, s in split.items()}

    point, medians = fit_pooled(train, PARAMS)
    low_model, high_model = fit_interval(train).values()
    q_low, q_high = QUANTILES
    print(
        f"Interval {q_low:.0%} to {q_high:.0%}: nominal coverage {q_high - q_low:.0%}"
    )

    print("\nIn-country test sets (local currency/month)")
    for c, df in test.items():
        df = df[df["city"].isin(medians[c].index)]  # as in combined.score_pooled
        x = pooled_features(SINGLE[c].features(df), c)
        low, high = ordered_interval(
            *(
                poland.to_rent(m.predict(x), df, medians[c])
                for m in (low_model, point, high_model)
            )
        )
        actual = df["price"].to_numpy()
        print(
            f"  {c}: n={len(df)} coverage"
            f" {evaluate.interval_coverage(actual, low, high):.1%},"
            f" median width {np.median(high - low):.0f}"
        )

    listings = evaluate.load_listings()
    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    city = np.array([x["city"] for x in listings])
    low, high = ordered_interval(
        *(estimate_rent_eur(m, listings) for m in (low_model, point, high_model))
    )
    print("\nValidation listings (EUR/month)")
    for name in [*np.unique(city), "All"]:
        rows = np.full(len(city), True) if name == "All" else city == name
        print(
            f"  {name:10s} n={rows.sum():2d} coverage"
            f" {evaluate.interval_coverage(actual[rows], low[rows], high[rows]):.1%}"
            f" (below {np.mean(actual[rows] < low[rows]):.1%},"
            f" above {np.mean(actual[rows] > high[rows]):.1%}),"
            f" median width {np.median(high[rows] - low[rows]):.0f}"
        )


if __name__ == "__main__":
    main()
