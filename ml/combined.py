"""Issue #10: combine the Germany (#8) and Poland (#9) rent models.

Needs both datasets in place (see ml/germany.py and ml/poland.py). Run:

    uv run python -m ml.combined

Ensemble: average of the two models' estimated rents.
Pooled: one model on both countries, features are the union (Germany has no
distances, left empty) plus `country`. Rows are weighted so each country has
the same total weight. A Slovenian listing is neither country, so it is
predicted once as each and the two estimates are averaged.
Both use the same splits (seed 42) as the single-country spikes.
"""

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import KFold, train_test_split

from ml import evaluate, germany, poland
from ml.poland import BEST_EFFORT_CANDIDATES, SEED, TEST_SIZE

POOLED_FEATURES = [*poland.FEATURES, "country"]
COUNTRY = {"DE": 0.0, "PL": 1.0}
# shortcut: settings chosen by the 5-fold CV in #8 and #9 (ml/data-sources.md);
# re-run ml.germany / ml.poland and update these if the data changes.
BEST_EFFORT = {
    "DE": BEST_EFFORT_CANDIDATES["hgb_absolute_error"],
    "PL": BEST_EFFORT_CANDIDATES["hgb_deeper"],
}
SINGLE = {"DE": germany, "PL": poland}
# Issue #32: the estimated rent's likely range, 10th to 90th percentile.
QUANTILES = (0.1, 0.9)


def pooled_features(x: pd.DataFrame, country: str) -> pd.DataFrame:
    """One country's feature frame in the pooled columns; missing ones are NaN."""
    return x.reindex(columns=POOLED_FEATURES).assign(country=COUNTRY[country])


def fit_pooled(train: dict[str, pd.DataFrame], params: dict, estimator=None):
    """Fit one model on both countries; each country's rows sum to equal weight.

    `estimator` (an unfitted scikit-learn regressor) replaces the default
    HistGradientBoostingRegressor(**params); used by ml/second_model.py (#36).
    """
    medians = {c: poland.city_medians(df) for c, df in train.items()}
    x = pd.concat(
        [pooled_features(SINGLE[c].features(df), c) for c, df in train.items()]
    )
    y = pd.concat([poland.relative_target(df, medians[c]) for c, df in train.items()])
    weight = np.concatenate([np.full(len(df), 1 / len(df)) for df in train.values()])
    model = (
        clone(estimator)
        if estimator is not None
        else HistGradientBoostingRegressor(random_state=SEED, **params)
    )
    model.fit(x, y, sample_weight=weight * len(weight) / len(train))
    return model, medians


def fit_interval(train: dict[str, pd.DataFrame]) -> dict:
    """{quantile: pooled quantile model} for each of QUANTILES (issue #32).

    Same data, target, features and weights as fit_pooled; only the loss changes.
    """
    return {
        q: fit_pooled(
            train,
            {},
            HistGradientBoostingRegressor(
                loss="quantile", quantile=q, random_state=SEED
            ),
        )[0]
        for q in QUANTILES
    }


def ordered_interval(
    low: np.ndarray, point: np.ndarray, high: np.ndarray
) -> tuple[np.ndarray, np.ndarray]:
    """Low and high widened where needed so that low <= point <= high.

    The three models are fitted separately, so for a few inputs they can cross.
    """
    return np.minimum(low, point), np.maximum(high, point)


def score_pooled(model, medians, test: dict[str, pd.DataFrame]) -> dict:
    """In-country MAE and MAPE of the pooled model, per country."""
    results = {}
    for c, df in test.items():
        df = df[df["city"].isin(medians[c].index)]  # as in germany.fit_and_score
        x = pooled_features(SINGLE[c].features(df), c)
        estimate = poland.to_rent(model.predict(x), df, medians[c])
        error = np.abs(estimate - df["price"].to_numpy())
        results[c] = {
            "mae": float(error.mean()),
            "mape": float((error / df["price"].to_numpy()).mean()),
        }
    return results


def cross_validate_pooled(
    train: dict[str, pd.DataFrame], params: dict, folds: int = 5, estimator=None
) -> float:
    """Mean over K folds of the two countries' MAPE (MAE is in PLN vs EUR)."""
    kfold = KFold(n_splits=folds, shuffle=True, random_state=SEED)
    splits = {c: list(kfold.split(df)) for c, df in train.items()}
    mapes = []
    for k in range(folds):
        fit = {c: df.iloc[splits[c][k][0]] for c, df in train.items()}
        val = {c: df.iloc[splits[c][k][1]] for c, df in train.items()}
        scores = score_pooled(*fit_pooled(fit, params, estimator), val)
        mapes.append(np.mean([s["mape"] for s in scores.values()]))
    return float(np.mean(mapes))


def slovenian_rent(relative: np.ndarray, listings: list[dict[str, str]]) -> np.ndarray:
    """Relative-to-median predictions -> EUR/month for the #7 listings."""
    median = np.array([evaluate.CITY_MEDIAN_EUR_PER_M2[x["city"]] for x in listings])
    size = np.array([float(x["size_m2"]) for x in listings])
    return relative * median * size


def ensemble_relative(models: dict, listings: list[dict[str, str]]) -> np.ndarray:
    """Average of the Germany and Poland models' predictions on the #7 listings."""
    return np.mean(
        [models[c].predict(SINGLE[c].slovenian_features(listings)) for c in models],
        axis=0,
    )


def pooled_relative(model, listings: list[dict[str, str]]) -> np.ndarray:
    """Predict each #7 listing as Germany and as Poland, and average."""
    return np.mean(
        [
            model.predict(pooled_features(SINGLE[c].slovenian_features(listings), c))
            for c in COUNTRY
        ],
        axis=0,
    )


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    train = {c: s[0] for c, s in split.items()}
    test = {c: s[1] for c, s in split.items()}
    for c in SINGLE:
        print(f"{c}: train {len(train[c])}, test {len(test[c])}")

    print("\nPooled best effort, 5-fold CV (mean of DE and PL MAPE):")
    cv = {
        name: cross_validate_pooled(train, p)
        for name, p in BEST_EFFORT_CANDIDATES.items()
    }
    for name, mape in cv.items():
        print(f"  {name:22s} {mape:.1%}")
    chosen = min(cv, key=cv.get)
    print(f"  chosen: {chosen}")

    listings = evaluate.load_listings()
    runs = {
        "comparison": ({"DE": {}, "PL": {}}, {}),
        "best effort": (BEST_EFFORT, BEST_EFFORT_CANDIDATES[chosen]),
    }
    for run, (single_params, pooled_params) in runs.items():
        singles = {
            c: SINGLE[c].fit_and_score(train[c], test[c], single_params[c])
            for c in SINGLE
        }
        model, medians = fit_pooled(train, pooled_params)
        print(f"\n{run}: in-country test MAE (local currency/month)")
        for c, s in score_pooled(model, medians, test).items():
            print(
                f"  pooled on {c}: MAE {s['mae']:.0f} (MAPE {s['mape']:.1%});"
                f" {c} alone {singles[c]['mae']:.0f} (MAPE {singles[c]['mape']:.1%})"
            )
        estimates = {
            "Germany": slovenian_rent(
                singles["DE"]["model"].predict(germany.slovenian_features(listings)),
                listings,
            ),
            "Poland": slovenian_rent(
                singles["PL"]["model"].predict(poland.slovenian_features(listings)),
                listings,
            ),
            "ensemble": slovenian_rent(
                ensemble_relative({c: singles[c]["model"] for c in SINGLE}, listings),
                listings,
            ),
            "pooled": slovenian_rent(pooled_relative(model, listings), listings),
        }
        print(f"{run}: Slovenian validation listings (#7), EUR/month")
        for name, estimate in estimates.items():
            for city, r in evaluate.score(listings, list(estimate)).items():
                print(
                    f"  {name:9s} {city:10s} n={r['n']:2d}"
                    f" MAE {r['mae_eur']:.0f} (MAPE {r['mape']:.1%})"
                    f" vs baseline {r['baseline_mae_eur']:.0f}"
                    f" (MAPE {r['baseline_mape']:.1%})"
                )


if __name__ == "__main__":
    main()
