import numpy as np
import pandas as pd
import pytest

from ml.poland import (
    CITY_CENTRES,
    city_medians,
    clean,
    distance_km,
    features,
    load_rent,
    relative_target,
    slovenian_features,
    to_rent,
)


def listing(id_, city, price, size, **extra):
    row = {
        "id": id_,
        "city": city,
        "price": price,
        "squareMeters": size,
        "rooms": 2,
        "floor": 1,
        "floorCount": 4,
        "buildYear": 2000,
        "hasBalcony": "yes",
        "hasElevator": "no",
        "centreDistance": 2.0,
        "collegeDistance": 1.0,
    }
    row.update(extra)
    return row


def test_load_rent_keeps_each_listing_once_at_latest_month(tmp_path):
    pd.DataFrame([listing("a", "lodz", 2000, 40)]).to_csv(
        tmp_path / "apartments_rent_pl_2023_11.csv", index=False
    )
    pd.DataFrame(
        [listing("a", "lodz", 2200, 40), listing("b", "lodz", 3000, 50)]
    ).to_csv(tmp_path / "apartments_rent_pl_2023_12.csv", index=False)

    df = load_rent(tmp_path)

    assert sorted(df["id"]) == ["a", "b"]
    assert df.set_index("id").loc["a", "price"] == 2200


def test_clean_drops_listings_far_below_city_median():
    df = pd.DataFrame(
        [
            listing("a", "lodz", 2000, 40),
            listing("b", "lodz", 2100, 40),
            listing("c", "lodz", 400, 40),  # 20 % of the city median
        ]
    )
    assert sorted(clean(df)["id"]) == ["a", "b"]


def test_relative_target_round_trips_to_rent():
    df = pd.DataFrame(
        [listing("a", "lodz", 2000, 40), listing("b", "krakow", 3900, 60)]
    )
    medians = city_medians(df)
    rel = relative_target(df, medians)
    assert rel.tolist() == pytest.approx([1.0, 1.0])
    assert to_rent(rel.to_numpy(), df, medians) == pytest.approx([2000, 3900])


def test_features_encode_yes_no_as_numbers():
    df = pd.DataFrame([listing("a", "lodz", 2000, 40, hasElevator=np.nan)])
    x = features(df)
    assert x.loc[0, "hasBalcony"] == 1.0
    assert np.isnan(x.loc[0, "hasElevator"])


def test_distance_km_between_the_two_city_centres():
    # Maribor to Ljubljana is about 100 km as the crow flies.
    km = distance_km(*CITY_CENTRES["Maribor"], CITY_CENTRES["Ljubljana"])
    assert 95 < km < 105


def test_slovenian_features_maps_ground_floor_and_unknowns_to_missing():
    base = {
        "city": "Maribor",
        "size_m2": "40",
        "rooms": "2",
        "floor": "0",
        "building_floors": "",
        "year_built": "1970",
        "balcony": "yes",
        "lift": "no",
        "lat": str(CITY_CENTRES["Maribor"][0]),
        "lon": str(CITY_CENTRES["Maribor"][1]),
    }
    x = slovenian_features([base])
    assert np.isnan(x.loc[0, "floor"])
    assert np.isnan(x.loc[0, "floorCount"])
    assert x.loc[0, "hasBalcony"] == 1.0
    assert x.loc[0, "hasElevator"] == 0.0
    assert x.loc[0, "centreDistance"] == pytest.approx(0.0)
    assert 0 < x.loc[0, "collegeDistance"] < 2
