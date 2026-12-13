"""Issue #36: second model family (random forest) vs the production gradient boosting.

Same pooled data, cleaning, 80/20 split (seed 42), features, weights and scoring
as ml/combined.py; the only change is the estimator. Needs both datasets in
place (see ml/germany.py and ml/poland.py). Run:

    uv run python -m ml.second_model

The forest's settings are chosen by 5-fold CV on the training splits only; the
validation listings are used for the final score and the paired bootstrap.
"""

import numpy as np
from sklearn.ensemble import RandomForestRegressor
from sklearn.model_selection import train_test_split

from ml import evaluate, poland
from ml.building import paired_bootstrap
from ml.combined import (
    SINGLE,
    cross_validate_pooled,
    fit_pooled,
    pooled_features,
    score_pooled,
)
from ml.poland import SEED, TEST_SIZE
from ml.train import PARAMS, estimate_rent_eur

# Light tuning: leaf size is the main regularizer of a forest.
FOREST_CANDIDATES = {
    "rf_leaf2": {"min_samples_leaf": 2},
    "rf_leaf5": {"min_samples_leaf": 5},
    "rf_leaf20": {"min_samples_leaf": 20},
    "rf_leaf50": {"min_samples_leaf": 50},
}


def forest(**params) -> RandomForestRegressor:
    return RandomForestRegressor(
        n_estimators=100, max_features=0.5, n_jobs=-1, random_state=SEED, **params
    )


def test_errors(model, medians, test: dict) -> dict[str, np.ndarray]:
    """Absolute error per test row and country (same rows as score_pooled)."""
    errors = {}
    for c, df in test.items():
        df = df[df["city"].isin(medians[c].index)]
        x = pooled_features(SINGLE[c].features(df), c)
        estimate = poland.to_rent(model.predict(x), df, medians[c])
        errors[c] = np.abs(estimate - df["price"].to_numpy())
    return errors


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    train = {c: s[0] for c, s in split.items()}
    test = {c: s[1] for c, s in split.items()}

    print("Random forest, 5-fold CV on the training splits (mean of DE and PL MAPE):")
    cv = {
        name: cross_validate_pooled(train, {}, estimator=forest(**p))
        for name, p in FOREST_CANDIDATES.items()
    }
    for name, mape in cv.items():
        print(f"  {name:10s} {mape:.1%}")
    chosen = min(cv, key=cv.get)
    print(f"  chosen: {chosen}")

    models = {
        "gradient boosting (production)": fit_pooled(train, PARAMS),
        f"random forest ({chosen})": fit_pooled(
            train, {}, forest(**FOREST_CANDIDATES[chosen])
        ),
    }
    print("\nIn-country test MAE (local currency/month)")
    for name, (model, medians) in models.items():
        for c, s in score_pooled(model, medians, test).items():
            print(f"  {name:32s} {c}: MAE {s['mae']:.0f} (MAPE {s['mape']:.1%})")

    listings = evaluate.load_listings()
    estimates = {
        name: estimate_rent_eur(model, listings) for name, (model, _) in models.items()
    }
    print("\nValidation listings, EUR/month")
    for name, estimate in estimates.items():
        for city, r in evaluate.score(listings, list(estimate)).items():
            print(
                f"  {name:32s} {city:10s} n={r['n']:2d}"
                f" MAE {r['mae_eur']:.0f} (MAPE {r['mape']:.1%})"
            )
        actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
        print(
            f"  {name:32s} All        n={len(listings)} MAE "
            f"{np.abs(estimate - actual).mean():.0f}"
        )

    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    city = np.array([x["city"] for x in listings])
    old, new = (np.abs(e - actual) for e in estimates.values())
    old_test, new_test = (test_errors(*m, test) for m in models.values())
    print("\nPaired bootstrap, forest minus production (negative = forest better):")
    for label, diff, groups in (
        (
            "DE test (EUR)",
            new_test["DE"] - old_test["DE"],
            np.zeros(len(old_test["DE"])),
        ),
        (
            "PL test (PLN)",
            new_test["PL"] - old_test["PL"],
            np.zeros(len(old_test["PL"])),
        ),
        ("validation (EUR)", new - old, city),
    ):
        r = paired_bootstrap(diff, groups)
        print(
            f"  {label:16s} mean {r['mean']:+.2f}, 95% CI {r['lo']:+.2f} to"
            f" {r['hi']:+.2f}, P(not better) {r['p_not_better']:.3f},"
            f" forest better on {r['better_on']}/{r['n']}"
        )


if __name__ == "__main__":
    main()
