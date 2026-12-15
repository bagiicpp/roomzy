import numpy as np
import pandas as pd

from ml.errors import OTHER_CITIES, UNKNOWN, by_segment, city_labels, segments


def frame(**columns):
    base = {
        "squareMeters": [30.0],
        "rooms": [1.0],
        "floor": [0.0],
        "buildYear": [1955.0],
    }
    return pd.DataFrame({**base, **columns})


def test_bin_edges_go_to_the_upper_bin():
    x = frame(squareMeters=[35.0], rooms=[2.0], floor=[1.0], buildYear=[1960.0])
    row = segments(x).iloc[0]

    assert row["size"] == "35-50 m2"
    assert row["rooms"] == "2"
    assert row["floor"] == "1-3"
    assert row["building age"] == "1960-89"


def test_missing_and_placeholder_values_are_unknown():
    x = frame(
        squareMeters=[80.0, 80.0],
        rooms=[np.nan, 5.0],
        floor=[999.0, np.nan],
        buildYear=[2090.0, np.nan],
    )
    labels = segments(x)

    assert list(labels["rooms"]) == [UNKNOWN, "4+"]
    assert list(labels["floor"]) == [UNKNOWN, UNKNOWN]
    assert list(labels["building age"]) == [UNKNOWN, UNKNOWN]
    assert list(labels["size"]) == ["70+ m2", "70+ m2"]


def test_clearly_worse_needs_enough_rows_and_a_ci_above_overall():
    n = 20
    labels = pd.DataFrame({"city": ["A"] * n + ["B"] * n + ["C"] * 3})
    actual = np.full(2 * n + 3, 100.0)
    # A and C are 50 % off, B exactly right
    estimate = np.concatenate([np.full(n, 150.0), actual[:n], np.full(3, 150.0)])
    table = by_segment(labels, estimate, actual).set_index("segment")

    assert table.loc["A", "clearly_worse"]
    assert not table.loc["B", "clearly_worse"]
    assert not table.loc["C", "clearly_worse"]  # too few rows
    assert table.loc["A", "bias"] == 50.0
    assert table.loc["A", "mape"] == 0.5


def test_a_tiny_but_certain_gap_is_not_clearly_worse():
    n = 1000
    labels = pd.DataFrame({"city": ["A"] * n + ["B"] * n})
    actual = np.full(2 * n, 100.0)
    # A is 10.5 % off, B 9.5 %: A's CI is above the 10 % overall, but only 5 % worse
    estimate = np.concatenate([np.full(n, 110.5), np.full(n, 109.5)])
    table = by_segment(labels, estimate, actual).set_index("segment")

    assert not table.loc["A", "clearly_worse"]


def test_small_cities_are_pooled():
    cities = pd.Series(["Berlin"] * 3 + ["Bonn"] * 2 + ["Ulm"])

    assert list(city_labels(cities, top=2)) == ["Berlin"] * 3 + ["Bonn"] * 2 + [
        OTHER_CITIES
    ]
