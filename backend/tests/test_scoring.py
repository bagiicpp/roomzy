import pytest
from fastapi.testclient import TestClient

from backend import scoring
from backend.main import app
from backend.schemas import Apartment, LocationResults, Preferences, TravelTime

DESTINATION = {"label": "FERI", "latitude": 46.56, "longitude": 15.64}


def results(*minutes):
    times = [TravelTime(mode="walk", minutes=m) for m in minutes] or None
    return LocationResults(travel_times=times, nearby_services=None)


def score(apartment=None, preferences=None, location=None):
    apartment = Apartment(
        latitude=46.56, longitude=15.64, size_m2=40, rooms=2, **(apartment or {})
    )
    preferences = Preferences(**(preferences or {}))
    return scoring.suitability(apartment, preferences, location or results())


def by_name(suitability):
    return {c.name: c for c in suitability.components}


@pytest.mark.parametrize(
    ("asking", "expected"),
    [(50000, 10), (60000, 10), (69000, 5), (78000, 0), (90000, 0)],
)
def test_affordability_boundaries(asking, expected):
    assert scoring.affordability(asking, 60000) == pytest.approx(expected)


@pytest.mark.parametrize(
    ("minutes", "expected"),
    [([5], 10), ([10], 10), ([27.5], 5), ([45], 0), ([60], 0), ([60, 27.5], 5)],
)
def test_location_uses_fastest_travel_time(minutes, expected):
    assert scoring.location(results(*minutes), True) == pytest.approx(expected)


@pytest.mark.parametrize(
    ("size", "expected"),
    [(40, 10), (30, 5), (20, 0), (10, 0), (60, 5), (80, 0), (100, 0)],
)
def test_size_is_softer_above_target_than_below(size, expected):
    assert scoring.size(size, 40) == pytest.approx(expected)


def test_amenities_is_share_of_desired_present():
    have = {"balcony": True, "lift": False}
    assert scoring.amenities(have, ["balcony"]) == 10
    assert scoring.amenities(have, ["balcony", "lift"]) == 5
    assert scoring.amenities(have, ["lift"]) == 0


def test_amenities_left_out_are_unknown_not_absent():
    have = {"balcony": True}
    assert scoring.amenities(have, ["balcony", "lift"]) == 10
    assert scoring.amenities(have, ["lift"]) == "data_unavailable"


def test_unavailable_reasons():
    assert scoring.affordability(None, None) == "preference_not_set"
    assert scoring.affordability(None, 60000) == "data_unavailable"
    assert scoring.size(40, None) == "preference_not_set"
    assert scoring.location(results(), False) == "preference_not_set"
    assert scoring.location(results(), True) == "data_unavailable"
    assert scoring.amenities({}, []) == "preference_not_set"


def test_score_is_weighted_mean_of_all_components():
    suitability = score(
        {"asking_rent_cents": 70000, "amenities": {"lift": True, "balcony": False}},
        {
            "budget_cents": 60000,  # affordability 10 * (1.3 - 7/6) / 0.3 = 4.44...
            "target_size_m2": 40,  # size 10
            "destination": DESTINATION,
            "amenities": ["lift", "balcony"],  # amenities 5
        },
        results(27.5),  # location 5
    )

    affordability = 10 * (1.3 - 70000 / 60000) / 0.3
    assert suitability.score == pytest.approx(
        0.3 * affordability + 0.3 * 5 + 0.2 * 10 + 0.2 * 5
    )
    assert {n: c.weight for n, c in by_name(suitability).items()} == pytest.approx(
        {"affordability": 0.3, "location": 0.3, "size": 0.2, "amenities": 0.2}
    )


def test_unavailable_components_are_dropped_and_weights_renormalised():
    suitability = score(
        {"asking_rent_cents": 60000},
        {"budget_cents": 60000, "target_size_m2": 20},  # affordability 10, size 5
    )

    components = by_name(suitability)
    assert components["affordability"].weight == pytest.approx(0.6)
    assert components["size"].weight == pytest.approx(0.4)
    assert suitability.score == pytest.approx(0.6 * 10 + 0.4 * 0)
    for name in ("location", "amenities"):
        assert components[name].value is None
        assert components[name].weight == 0
        assert components[name].unavailable_reason == "preference_not_set"


def test_nothing_set_means_no_score():
    suitability = score()

    assert suitability.score is None
    assert len(suitability.components) == 4
    assert all(c.value is None and c.weight == 0 for c in suitability.components)
    assert all(
        c.unavailable_reason == "preference_not_set" for c in suitability.components
    )


def test_perfect_match_never_exceeds_ten():
    suitability = score(
        {"asking_rent_cents": 1000, "amenities": {"lift": True}},
        {
            "budget_cents": 60000,
            "target_size_m2": 40,
            "destination": DESTINATION,
            "amenities": ["lift"],
        },
        results(5),
    )

    assert suitability.score == 10


def test_analyze_scores_from_the_requests_preferences():
    body = {
        "apartment": {
            "latitude": 46.56,
            "longitude": 15.64,
            "sizeM2": 40,
            "rooms": 2,
            "askingRentCents": 60000,
        },
        "preferences": {"budgetCents": 60000, "targetSizeM2": 40},
    }
    with TestClient(app) as client:
        suitability = client.post("/analyze", json=body).json()["suitability"]

    assert suitability["score"] == 10
    assert [c["name"] for c in suitability["components"]] == [
        "affordability",
        "location",
        "size",
        "amenities",
    ]


FULL = {
    "apartment": {"asking_rent_cents": 60000},  # affordability 10, size 7.5
    "preferences": {"budget_cents": 60000, "target_size_m2": 32},
}


def test_custom_weights_change_the_score():
    suitability = score(
        FULL["apartment"], {**FULL["preferences"], "weights": {"size": 60}}
    )

    # affordability default 30, size 60: renormalised to 1/3 and 2/3
    assert by_name(suitability)["size"].weight == pytest.approx(2 / 3)
    assert suitability.score == pytest.approx((10 + 2 * 7.5) / 3)


def test_weights_left_out_use_the_defaults():
    explicit = score(
        FULL["apartment"],
        {**FULL["preferences"], "weights": {"affordability": 30, "size": 20}},
    )
    partial = score(FULL["apartment"], {**FULL["preferences"], "weights": {}})

    assert partial == explicit
    assert partial.score == pytest.approx(0.6 * 10 + 0.4 * 7.5)


def test_zero_weight_component_is_still_shown():
    suitability = score(
        FULL["apartment"], {**FULL["preferences"], "weights": {"size": 0}}
    )

    size = by_name(suitability)["size"]
    assert size.value == 7.5
    assert size.weight == 0
    assert suitability.score == 10


def test_all_available_weights_zero_means_no_score():
    suitability = score(
        FULL["apartment"],
        {**FULL["preferences"], "weights": {"affordability": 0, "size": 0}},
    )

    assert suitability.score is None
    assert by_name(suitability)["size"].value == 7.5
    assert all(c.weight == 0 for c in suitability.components)


def test_analyze_applies_weights_and_rejects_out_of_range():
    body = {
        "apartment": {"latitude": 46.56, "longitude": 15.64, "sizeM2": 40, "rooms": 2},
        "preferences": {"targetSizeM2": 40, "weights": {"size": 100}},
    }
    with TestClient(app) as client:
        ok = client.post("/analyze", json=body)
        for bad in (101, -1, 5.5):
            body["preferences"]["weights"] = {"size": bad}
            assert client.post("/analyze", json=body).status_code == 422
        body["preferences"]["weights"] = {"sauna": 5}
        assert client.post("/analyze", json=body).status_code == 422

    assert ok.status_code == 200
