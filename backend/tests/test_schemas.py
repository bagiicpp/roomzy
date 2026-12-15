import re
import typing
from pathlib import Path

import pytest
from pydantic import ValidationError

from backend.schemas import AmenityCode, AnalyzeRequest, AnalyzeResponse

PREFERENCES_TS = Path(__file__).parents[2] / "mobile" / "src" / "lib" / "preferences.ts"

# The example pair from the #19 PR description; api.ts has the same fixtures.
EXAMPLE_REQUEST = {
    "apartment": {
        "latitude": 46.5598,
        "longitude": 15.6385,
        "sizeM2": 45,
        "rooms": 2,
        "floor": 3,
        "buildingFloors": 5,
        "yearBuilt": 1978,
        "askingRentCents": 55000,
        "amenities": {"balcony": True, "lift": False, "furnished": True},
    },
    "preferences": {
        "budgetCents": 50000,
        "targetSizeM2": 40,
        "destination": {
            "label": "FERI, Koroška cesta 46",
            "latitude": 46.562063,
            "longitude": 15.623446,
        },
        "amenities": ["balcony", "parking"],
    },
}

EXAMPLE_RESPONSE = {
    "estimatedRentCents": 52000,
    "estimateUnavailableReason": None,
    "estimatedRentRange": {"lowCents": 46000, "highCents": 61000},
    "modelVersion": "pooled-2026-12-08",
    "rentDifferenceCents": 3000,
    "explanation": {
        "baseRentCents": 48000,
        "contributions": [
            {"feature": "Location", "contributionCents": 4500},
            {"feature": "Building age", "contributionCents": -2500},
            {"feature": "Size", "contributionCents": 1800},
            {"feature": "Balcony and lift", "contributionCents": 1200},
            {"feature": "Floor", "contributionCents": -600},
            {"feature": "Rooms", "contributionCents": -400},
        ],
    },
    "suitability": {
        "score": 5.5,
        "components": [
            {
                "name": "affordability",
                "value": 4.0,
                "weight": 0.4,
                "unavailableReason": None,
            },
            {"name": "size", "value": 9.0, "weight": 0.2, "unavailableReason": None},
            {
                "name": "location",
                "value": None,
                "weight": 0.2,
                "unavailableReason": "data_unavailable",
            },
            {
                "name": "amenities",
                "value": 5.0,
                "weight": 0.2,
                "unavailableReason": None,
            },
        ],
    },
    "location": {
        "travelTimes": [
            {"mode": "walk", "minutes": 14},
            {"mode": "bike", "minutes": 5},
        ],
        "travelTimesUnavailableReason": None,
        "nearbyServices": [
            {
                "category": "grocery",
                "count": 3,
                "nearestName": "Spar",
                "nearestDistanceM": 180,
            },
            {
                "category": "transit_stop",
                "count": 5,
                "nearestName": None,
                "nearestDistanceM": 90,
            },
            {
                "category": "pharmacy",
                "count": 1,
                "nearestName": "Lekarna Tabor",
                "nearestDistanceM": 650,
            },
            {
                "category": "gym",
                "count": 0,
                "nearestName": None,
                "nearestDistanceM": None,
            },
        ],
        "nearbyServicesUnavailableReason": None,
        "attribution": [
            "(c) openrouteservice.org by HeiGIT",
            "(c) OpenStreetMap contributors",
        ],
    },
    "analyzedAt": "2026-12-12T22:00:00Z",
}


def test_example_pair_round_trips_in_camel_case():
    request = AnalyzeRequest.model_validate(EXAMPLE_REQUEST)
    response = AnalyzeResponse.model_validate(EXAMPLE_RESPONSE)

    assert request.apartment.size_m2 == 45
    assert request.model_dump(by_alias=True, exclude_unset=True) == EXAMPLE_REQUEST
    assert (
        response.model_dump(by_alias=True, mode="json")["rentDifferenceCents"] == 3000
    )


def test_only_apartment_basics_are_required():
    request = AnalyzeRequest.model_validate(
        {"apartment": {"latitude": 46.05, "longitude": 14.5, "sizeM2": 30, "rooms": 1}}
    )

    assert request.apartment.asking_rent_cents is None
    assert request.preferences.budget_cents is None
    assert request.preferences.destination is None


@pytest.mark.parametrize(
    "change",
    [
        {"sizeM2": 0},
        {"latitude": 91},
        {"askingRentCents": 550.5},
        {"amenities": {"sauna": True}},
    ],
)
def test_invalid_apartment_is_rejected(change):
    apartment = {**EXAMPLE_REQUEST["apartment"], **change}

    with pytest.raises(ValidationError):
        AnalyzeRequest.model_validate({"apartment": apartment})


def test_amenity_codes_match_mobile():
    mobile_codes = re.findall(
        r"code: '(\w+)'", PREFERENCES_TS.read_text(encoding="utf-8")
    )

    assert set(mobile_codes) == set(typing.get_args(AmenityCode))
