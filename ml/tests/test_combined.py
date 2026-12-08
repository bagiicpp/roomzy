import numpy as np
import pandas as pd
import pytest

from ml.combined import fit_pooled, pooled_relative, score_pooled, slovenian_rent

SLOVENIAN = [
    {
        "city": city,
        "size_m2": "40",
        "rooms": "2",
        "floor": "0",
        "building_floors": "4",
        "year_built": "1990",
        "balcony": "yes",
        "lift": "no",
        "lat": "46.56",
        "lon": "15.64",
    }
    for city in ("Maribor", "Maribor")
]


def frame(country, n, rent_per_m2):
    rng = np.random.default_rng(0)
    size = rng.uniform(20, 100, n)
    df = pd.DataFrame(
        {
            "city": "Berlin" if country == "DE" else "lodz",
            "price": size * rent_per_m2,
            "squareMeters": size,
            "rooms": 2,
            "floor": 1,
            "floorCount": 4,
            "buildYear": 2000,
        }
    )
    if country == "DE":
        return df.assign(hasBalcony=True, hasElevator=False)
    return df.assign(
        hasBalcony="yes", hasElevator="no", centreDistance=2.0, collegeDistance=1.0
    )


class CountryStub:
    """Predicts 1 for Germany rows and 3 for Poland rows, and records inputs."""

    def predict(self, x):
        self.last = x
        return x["country"].to_numpy() * 2 + 1


def test_pooled_relative_averages_the_two_country_predictions():
    stub = CountryStub()
    assert list(pooled_relative(stub, SLOVENIAN)) == [2.0, 2.0]


def test_slovenian_rent_uses_city_median_and_size():
    assert slovenian_rent(np.array([1.0, 0.5]), SLOVENIAN) == pytest.approx(
        [11.28 * 40, 11.28 * 20]
    )


def test_pooled_model_fits_both_countries_and_scores_each():
    train = {"DE": frame("DE", 200, 10.0), "PL": frame("PL", 20, 50.0)}
    model, medians = fit_pooled(train, {})

    scores = score_pooled(model, medians, train)

    # every listing sits exactly on its city median, so a fitted model is near-perfect
    assert scores["DE"]["mape"] < 0.01
    assert scores["PL"]["mape"] < 0.01
