import numpy as np
import pandas as pd

from ml.building import add_building, paired_bootstrap


def frame(**cols):
    base = {
        "squareMeters": [60.0],
        "rooms": [3.0],
        "floor": [2.0],
        "floorCount": [4.0],
        "buildYear": [1975.0],
        "hasElevator": [0.0],
    }
    return pd.DataFrame({**base, **{k: [v] for k, v in cols.items()}})


def test_age_buckets_follow_the_edges():
    years = [1900, 1945, 1946, 1969, 1970, 1989, 1990, 2009, 2010, 2024]
    x = pd.concat([frame(buildYear=y) for y in years])
    assert list(add_building(x)["ageBucket"]) == [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]


def test_ground_top_walkup_and_room_size():
    out = add_building(pd.concat([frame(floor=0), frame(floor=4), frame(floor=2)]))
    assert list(out["isGroundFloor"]) == [1, 0, 0]
    assert list(out["isTopFloor"]) == [0, 1, 0]
    assert list(out["walkUpFloors"]) == [0, 4, 2]
    assert list(out["m2PerRoom"]) == [20, 20, 20]
    assert add_building(frame(floor=3, hasElevator=1.0))["walkUpFloors"][0] == 0


def test_unknown_and_placeholder_values_stay_nan():
    out = add_building(
        frame(floor=np.nan, floorCount=999, buildYear=2090, rooms=999.99)
    )
    assert out[["ageBucket", "isGroundFloor", "isTopFloor"]].isna().all().all()
    assert out["walkUpFloors"].isna().all() and out["m2PerRoom"].isna().all()


def test_paired_bootstrap_ci_excludes_zero_for_a_clear_gain():
    diff = np.full(40, -5.0)
    b = paired_bootstrap(diff, np.repeat(["a", "b"], 20))
    assert b["mean"] == -5 and b["hi"] < 0 and b["better_on"] == 40
