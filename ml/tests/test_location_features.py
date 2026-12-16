import numpy as np
import pandas as pd
import pytest

from ml import combined, germany, location, poland


def city(name, country, lat, lon, population, alternates=""):
    return {
        "name": name,
        "alternates": alternates,
        "lat": str(lat),
        "lon": str(lon),
        "country": country,
        "population": str(population),
    }


CITIES = location.city_table(
    pd.DataFrame(
        [
            city("Halle", "DE", 51.0, 7.0, 20_000),
            city("Halle (Saale)", "DE", 51.5, 12.0, 100_000, "Halle,Halle Saale"),
            city("Kraków", "PL", 50.0, 20.0, 800_000, "Cracow"),
            city("Maribor", "SI", 46.55, 15.64, 100_000),
            city("Ljubljana", "SI", 46.05, 14.50, 280_000),
        ]
    )
)
POSTCODES = pd.DataFrame(
    {"lat": [51.5, 53.0], "lon": [12.1, 12.0]}, index=["06108", "99999"]
)


def listing(**values):
    empty = dict.fromkeys(
        ["rooms", "floor", "building_floors", "year_built", "balcony", "lift"], ""
    )
    base = {"city": "Maribor", "size_m2": "50", "lat": "46.557458", "lon": "15.644248"}
    return {**empty, **base, **values}


def test_names_match_across_spellings_and_the_largest_city_wins():
    assert location.normalise("Halle_Saale") == location.normalise("Halle (Saale)")
    assert location.normalise("Łódź") == "lodz"
    assert CITIES["DE", "halle"][2] == 100_000
    assert CITIES["PL", "krakow"] == CITIES["PL", "cracow"]


def test_haversine_matches_the_distance_used_in_production():
    got = location.haversine_km([46.5], [15.6], [46.6], [15.7])[0]
    assert got == pytest.approx(poland.distance_km(46.5, 15.6, (46.6, 15.7)))


def test_germany_distance_is_empty_without_a_centre_a_point_or_a_plausible_match():
    df = pd.DataFrame(
        {
            "city": ["Halle_Saale", "Nordsachsen_Kreis", "Halle_Saale", "Halle_Saale"],
            "postcode": ["06108", "06108", "00000", "99999"],  # last one: ~167 km away
        },
        index=[7, 8, 9, 10],
    )
    out = location.add_germany(df, POSTCODES, CITIES)
    assert out["centreDistance"].iloc[0] == pytest.approx(6.92, abs=0.01)
    assert out["centreDistance"].iloc[1:].isna().all()
    assert out["logPopulation"].iloc[0] == 5
    assert np.isnan(out["logPopulation"].iloc[1])


def test_features_reach_the_pooled_frame_for_every_country_and_are_removed_again():
    columns = ["centreDistance", "logPopulation"]
    de = pd.DataFrame(
        {
            **{name: [1.0] for name in germany.FEATURES},
            "centreDistance": [2.5],
            "logPopulation": [5.0],
        }
    )
    before = list(combined.POOLED_FEATURES)
    with location.location_features(columns, CITIES):
        x = combined.pooled_features(combined.SINGLE["DE"].features(de), "DE")
        assert x[columns].iloc[0].tolist() == [2.5, 5.0]
        for c in ("DE", "PL"):  # a Slovenian listing predicted as either country
            s = combined.SINGLE[c].slovenian_features([listing()])
            s = combined.pooled_features(s, c)
            assert s["centreDistance"].iloc[0] == pytest.approx(0, abs=1e-6)
            assert s["logPopulation"].iloc[0] == 5
    assert combined.POOLED_FEATURES == before
    assert combined.SINGLE == {"DE": germany, "PL": poland}
