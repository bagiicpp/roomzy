"""Issue #35: building feature family on top of the pooled rent model.

Adds age bucket, ground/top floor, lift x floor and m2 per room, built only from
columns all three sources share (size, rooms, floor, floor count, year built,
lift). Same split, fitting and scoring as ml/combined.py; the production feature
list (combined.POOLED_FEATURES) is not touched, the new features are added by
patching `combined.pooled_features` for the experiment only. Needs both
datasets in place. Run:

    uv run python -m ml.building
"""

from contextlib import contextmanager, nullcontext
from unittest import mock

import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split

from ml import combined, evaluate, poland
from ml.combined import SINGLE
from ml.poland import SEED, TEST_SIZE

BUILDING_FEATURES = [
    "ageBucket",
    "isGroundFloor",
    "isTopFloor",
    "walkUpFloors",
    "m2PerRoom",
]
# Upper edges of the age buckets: before 1946, 1946-69, 1970-89, 1990-2009, 2010+.
AGE_EDGES = [1946, 1970, 1990, 2010]
BOOTSTRAP_RESAMPLES = 10_000
MODEL_SEEDS = [42, 0, 1, 2, 3]  # first one is the shared SEED; the rest check fit noise


def add_building(x: pd.DataFrame) -> pd.DataFrame:
    """Add the building features to a frame with the pooled columns.

    Unknown stays NaN. Implausible values (the Germany data has 999 and 2090
    placeholders) are treated as unknown for these features only.
    """
    year = x["buildYear"].where(x["buildYear"].between(1800, 2025))
    floor = x["floor"].where(x["floor"] <= 60)
    floors = x["floorCount"].where(x["floorCount"] <= 60)
    rooms = x["rooms"].where(x["rooms"].between(1, 20))
    out = x.copy()
    out["ageBucket"] = np.where(year.isna(), np.nan, np.digitize(year, AGE_EDGES))
    out["isGroundFloor"] = (floor == 0).astype(float).where(floor.notna())
    out["isTopFloor"] = (
        ((floor > 0) & (floor == floors))
        .astype(float)
        .where(floor.notna() & floors.notna())
    )
    # Floors climbed on foot: 0 with a lift, the floor number without one.
    out["walkUpFloors"] = (floor * (1 - x["hasElevator"])).where(floor.notna())
    out["m2PerRoom"] = x["squareMeters"] / rooms
    return out


@contextmanager
def building_features():
    """Make every combined.* function feed the model the building features too."""
    original = combined.pooled_features
    wrapped = lambda x, country: add_building(original(x, country))
    with mock.patch.object(combined, "pooled_features", wrapped):
        yield


def paired_bootstrap(diff: np.ndarray, groups: np.ndarray, seed: int = SEED) -> dict:
    """Mean of paired error differences with a 95 % CI, resampled within groups.

    `diff` is new minus current absolute error per row; negative means new is better.
    """
    rng = np.random.default_rng(seed)
    parts = [diff[groups == g] for g in np.unique(groups)]
    means = np.zeros(BOOTSTRAP_RESAMPLES)
    chunk = 250  # keeps the 54k-row Germany resample matrix small
    for part in parts:
        for i in range(0, BOOTSTRAP_RESAMPLES, chunk):
            sample = rng.choice(part, (chunk, len(part)))
            means[i : i + chunk] += sample.sum(axis=1) / len(diff)
    return {
        "mean": float(diff.mean()),
        "lo": float(np.percentile(means, 2.5)),
        "hi": float(np.percentile(means, 97.5)),
        "p_not_better": float((means >= 0).mean()),
        "better_on": int((diff < 0).sum()),
        "n": len(diff),
    }


def run(train, test, listings, params: dict, seed: int, building: bool) -> dict:
    """Absolute errors per row: in-country test (EUR/PLN) and validation (EUR)."""
    with (
        mock.patch.object(combined, "SEED", seed),
        building_features() if building else nullcontext(),
    ):
        model, medians = combined.fit_pooled(train, params)
        errors = {}
        for c, df in test.items():
            df = df[df["city"].isin(medians[c].index)]
            x = combined.pooled_features(SINGLE[c].features(df), c)
            estimate = poland.to_rent(model.predict(x), df, medians[c])
            errors[c] = np.abs(estimate - df["price"].to_numpy())
        estimate = combined.slovenian_rent(
            combined.pooled_relative(model, listings), listings
        )
    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    errors["SI"] = np.abs(estimate - actual)
    return errors


def main() -> None:
    data = {c: m.clean(m.load_rent()) for c, m in SINGLE.items()}
    split = {
        c: train_test_split(df, test_size=TEST_SIZE, random_state=SEED)
        for c, df in data.items()
    }
    train = {c: s[0] for c, s in split.items()}
    test = {c: s[1] for c, s in split.items()}
    listings = evaluate.load_listings()
    cities = np.array([x["city"] for x in listings])
    runs = {
        "comparison": {},
        "best effort": poland.BEST_EFFORT_CANDIDATES["hgb_absolute_error"],
    }
    for name, params in runs.items():
        print(f"\n{name}: params {params}")
        results = {}
        for seed in MODEL_SEEDS:
            cur = run(train, test, listings, params, seed, building=False)
            new = run(train, test, listings, params, seed, building=True)
            results[seed] = (cur, new)
            print(
                f"  seed {seed:2d}: DE test MAE {cur['DE'].mean():.1f} -> {new['DE'].mean():.1f},"
                f" PL {cur['PL'].mean():.1f} -> {new['PL'].mean():.1f},"
                f" validation {cur['SI'].mean():.1f} -> {new['SI'].mean():.1f}"
            )
        cur, new = results[SEED]
        print(
            f"  paired bootstrap, seed {SEED} (building minus current; negative is better):"
        )
        for label, key, groups in (
            ("DE test", "DE", np.zeros(len(cur["DE"]))),
            ("PL test", "PL", np.zeros(len(cur["PL"]))),
            ("validation", "SI", cities),
        ):
            b = paired_bootstrap(new[key] - cur[key], groups)
            print(
                f"    {label:10s} n={b['n']:5d} mean {b['mean']:+.2f}"
                f" CI {b['lo']:+.2f} to {b['hi']:+.2f}"
                f" P(not better) {b['p_not_better']:.3f} better on {b['better_on']}/{b['n']}"
            )
        for city in ("Maribor", "Ljubljana"):
            mask = cities == city
            b = paired_bootstrap(new["SI"][mask] - cur["SI"][mask], cities[mask])
            print(
                f"    {city:10s} n={b['n']:5d} MAE {cur['SI'][mask].mean():.1f} ->"
                f" {new['SI'][mask].mean():.1f}, mean {b['mean']:+.2f}"
                f" CI {b['lo']:+.2f} to {b['hi']:+.2f}"
            )


if __name__ == "__main__":
    main()
