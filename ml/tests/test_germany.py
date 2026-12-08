import numpy as np
import pandas as pd

from ml.germany import FEATURES, clean, load_rent, slovenian_features


def raw_row(scout_id, city, rent, size, **extra):
    row = {
        "scoutId": scout_id,
        "regio2": city,
        "baseRent": rent,
        "livingSpace": size,
        "noRooms": 2,
        "floor": 0,
        "numberOfFloors": 4,
        "yearConstructed": 2000,
        "balcony": True,
        "lift": False,
        "description": "ignored",
    }
    row.update(extra)
    return row


def test_load_rent_dedups_by_scout_id_and_renames(tmp_path):
    path = tmp_path / "immo_data.csv"
    pd.DataFrame([raw_row(1, "Berlin", 500, 50), raw_row(1, "Berlin", 500, 50)]).to_csv(
        path, index=False
    )

    df = load_rent(path)

    assert len(df) == 1
    assert {"price", "squareMeters", "city", *FEATURES} <= set(df.columns)
    assert "description" not in df.columns


def test_clean_drops_zero_values_and_relative_outliers():
    rows = [raw_row(i, "Berlin", 500, 50) for i in range(5)] + [
        raw_row(10, "Berlin", 0, 50),  # no rent
        raw_row(11, "Berlin", 500, 0),  # no size
        raw_row(12, "Berlin", 100, 50),  # 20 % of the city median
        raw_row(13, "Berlin", 2500, 50),  # 5x the city median
    ]
    df = pd.DataFrame(rows).rename(
        columns={"regio2": "city", "baseRent": "price", "livingSpace": "squareMeters"}
    )
    assert sorted(clean(df)["scoutId"]) == [0, 1, 2, 3, 4]


def test_slovenian_features_keep_ground_floor_and_map_yes_no():
    listing = {
        "size_m2": "40",
        "rooms": "2",
        "floor": "0",
        "building_floors": "",
        "year_built": "1970",
        "balcony": "yes",
        "lift": "no",
    }
    x = slovenian_features([listing])

    assert list(x.columns) == FEATURES
    row = x.iloc[0]
    assert row["floor"] == 0
    assert np.isnan(row["floorCount"])
    assert (row["hasBalcony"], row["hasElevator"]) == (1.0, 0.0)
