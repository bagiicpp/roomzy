"""Issue #27: smoke test of a running backend, by default the Render deployment.

    uv run python -m backend.smoke [base-url]

Wakes the server, then checks /model, /analyze on a few validation listings
(shape and plausible values), outside coverage, /geocode and /listing-picture. Prints one line
per check and exits 1 if any fails. Makes about 8 requests, inside the rate
limits (#39). Never run by pytest: tests/test_smoke.py checks the logic offline.
"""

import re
import sys
from collections.abc import Callable
from pathlib import Path

import httpx

from backend.schemas import (
    AnalyzeResponse,
    GeocodeResult,
    ListingPictureValues,
    ModelInfo,
)
from ml import evaluate

DEPLOYED_URL = "https://roomzy-epr9.onrender.com"
RENDER_YAML = Path(__file__).parent.parent / "render.yaml"
WAKE_TIMEOUT_SECONDS = 120.0  # the free instance can take about a minute to wake
TIMEOUT_SECONDS = 30.0
LISTINGS_PER_CITY = 2
# Plausible rent per m2 in EUR/month for Maribor and Ljubljana.
MIN_EUR_PER_M2, MAX_EUR_PER_M2 = 5.0, 40.0
FERI = {"label": "FERI", "latitude": 46.562063, "longitude": 15.623446}
# Budget and size give the suitability score something to work with.
PREFERENCES = {"budgetCents": 60000, "targetSizeM2": 40}
CELJE = (46.2309, 15.2604)
GEOCODE_QUERY = "Koroška cesta 46 Maribor"
# A made-up listing (#89): 650 EUR a month, 45.5 m2, 2 rooms.
LISTING_PICTURE = Path(__file__).parent / "smoke_listing_picture.jpg"
PICTURE_RENT_CENTS, PICTURE_SIZE_M2, PICTURE_ROOMS = 65000, 45.5, 2


class CheckFailed(Exception):
    pass


def expect(condition: bool, message: str) -> None:
    if not condition:
        raise CheckFailed(message)


def apartment(listing: dict[str, str]) -> dict:
    """A validation listing (#7 CSV row) as the contract's Apartment JSON."""

    def number(column: str, kind=float):
        return kind(listing[column]) if listing[column] else None

    return {
        "latitude": float(listing["lat"]),
        "longitude": float(listing["lon"]),
        "sizeM2": float(listing["size_m2"]),
        "rooms": float(listing["rooms"]),
        "floor": number("floor", int),
        "buildingFloors": number("building_floors", int),
        "yearBuilt": number("year_built", int),
        "askingRentCents": int(listing["asking_rent_cents"]),
        "amenities": {
            code: listing[column] == "yes"
            for code, column in (("balcony", "balcony"), ("lift", "lift"))
            if listing[column]
        },
    }


def sample_listings() -> list[dict[str, str]]:
    listings = evaluate.load_listings()
    return [
        x
        for city in evaluate.CITY_MEDIAN_EUR_PER_M2
        for x in [x for x in listings if x["city"] == city][:LISTINGS_PER_CITY]
    ]


def deployed_model_version() -> str | None:
    """The model version render.yaml points ROOMZY_MODEL at, if it can tell."""
    match = re.search(r"releases/download/model-(\S+)", RENDER_YAML.read_text())
    return match.group(1) if match else None


def post_analyze(http: httpx.Client, body: dict) -> AnalyzeResponse:
    response = http.post("/analyze", json=body)
    expect(response.status_code == 200, f"status {response.status_code}")
    return AnalyzeResponse.model_validate(response.json())


def check_health(http: httpx.Client) -> str:
    response = http.get("/health", timeout=WAKE_TIMEOUT_SECONDS)
    expect(response.status_code == 200, f"status {response.status_code}")
    expect(response.json() == {"status": "ok"}, f"body {response.text}")
    return "ok"


def check_model(http: httpx.Client) -> str:
    response = http.get("/model")
    expect(response.status_code == 200, f"status {response.status_code}")
    info = ModelInfo.model_validate(response.json())
    expected = deployed_model_version()
    expect(
        expected is None or info.version == expected,
        f"serves {info.version}, render.yaml says {expected}",
    )
    return f"{info.version}, validation MAE {info.validation_mae_cents / 100:.0f} EUR"


def check_listing(listing: dict[str, str], with_destination: bool):
    def check(http: httpx.Client) -> str:
        preferences = {**PREFERENCES, "destination": FERI if with_destination else None}
        body = {"apartment": apartment(listing), "preferences": preferences}
        result = post_analyze(http, body)
        estimate = result.estimated_rent_cents
        expect(
            estimate is not None,
            f"no estimate: {result.estimate_unavailable_reason}",
        )
        per_m2 = estimate / 100 / float(listing["size_m2"])
        expect(
            MIN_EUR_PER_M2 <= per_m2 <= MAX_EUR_PER_M2,
            f"implausible {per_m2:.1f} EUR/m2",
        )
        explanation = result.explanation
        expect(explanation is not None, "no explanation")
        expect(
            explanation.base_rent_cents
            + sum(c.contribution_cents for c in explanation.contributions)
            == estimate,
            "explanation does not add up to the estimate",
        )
        rent_range = result.estimated_rent_range
        if rent_range is not None:
            expect(
                rent_range.low_cents <= estimate <= rent_range.high_cents,
                "estimate outside its likely range",
            )
        expect(result.suitability.score is not None, "no suitability score")
        location = result.location
        expect(
            location.nearby_services is not None,
            f"nearby services {location.nearby_services_unavailable_reason}",
        )
        if with_destination:
            expect(
                location.travel_times is not None,
                f"travel times {location.travel_times_unavailable_reason}",
            )
        asking = int(listing["asking_rent_cents"])
        shown_range = (
            ""
            if rent_range is None
            else f" (likely {rent_range.low_cents / 100:.0f}"
            f"-{rent_range.high_cents / 100:.0f})"
        )
        return (
            f"estimate {estimate / 100:.0f}{shown_range}, asking {asking / 100:.0f} EUR"
        )

    return check


def check_outside_coverage(http: httpx.Client) -> str:
    latitude, longitude = CELJE
    body = {
        "apartment": {
            "latitude": latitude,
            "longitude": longitude,
            "sizeM2": 45,
            "rooms": 2,
        }
    }
    result = post_analyze(http, body)
    expect(result.estimated_rent_cents is None, "Celje got an estimate")
    expect(
        result.estimate_unavailable_reason == "outside_coverage",
        f"reason {result.estimate_unavailable_reason}",
    )
    return "outside_coverage"


def check_geocode(http: httpx.Client) -> str:
    response = http.get("/geocode", params={"q": GEOCODE_QUERY})
    expect(response.status_code == 200, f"status {response.status_code}")
    results = [GeocodeResult.model_validate(x) for x in response.json()]
    expect(any(r.city == "Maribor" for r in results), "no result in Maribor")
    expect("X-Attribution" in response.headers, "no attribution header")
    return results[0].label


def check_listing_picture(http: httpx.Client) -> str:
    response = http.post(
        "/listing-picture",
        content=LISTING_PICTURE.read_bytes(),
        headers={"Content-Type": "image/jpeg"},
    )
    expect(
        response.status_code == 200, f"status {response.status_code} {response.text}"
    )
    values = ListingPictureValues.model_validate(response.json())
    read = (values.asking_rent_cents, values.size_m2, values.rooms)
    expected = (PICTURE_RENT_CENTS, PICTURE_SIZE_M2, PICTURE_ROOMS)
    expect(read == expected, f"read rent, size and rooms {read}, expected {expected}")
    return f"{values.asking_rent_cents / 100:.0f} EUR, {values.size_m2} m2, {values.rooms:g} rooms"


def checks() -> list[tuple[str, Callable[[httpx.Client], str]]]:
    listed = [
        (
            f"analyze {x['city']} {x['size_m2']} m2"
            + (" + destination" if i == 0 else ""),
            check_listing(x, with_destination=i == 0),
        )
        for i, x in enumerate(sample_listings())
    ]
    return [
        ("health", check_health),
        ("model", check_model),
        *listed,
        ("analyze outside coverage", check_outside_coverage),
        ("geocode", check_geocode),
        ("listing picture", check_listing_picture),
    ]


def run(http: httpx.Client) -> bool:
    """Run every check, print one line each; True if all passed."""
    passed = True
    for name, check in checks():
        try:
            detail, ok = check(http), True
        except CheckFailed as error:
            detail, ok = str(error), False
        except (httpx.HTTPError, ValueError) as error:
            detail, ok = f"{type(error).__name__}: {error}", False
        passed &= ok
        print(f"{'PASS' if ok else 'FAIL'}  {name}: {detail}")
    return passed


def main(argv: list[str]) -> int:
    sys.stdout.reconfigure(encoding="utf-8")  # addresses like "Koroška"
    base_url = argv[1] if len(argv) > 1 else DEPLOYED_URL
    print(f"Smoke test of {base_url}")
    with httpx.Client(base_url=base_url, timeout=TIMEOUT_SECONDS) as http:
        return 0 if run(http) else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
