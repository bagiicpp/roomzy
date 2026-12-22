import json
from urllib.parse import parse_qs

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import location
from backend.location import ORS_KEY_ENV, lookup
from backend.main import app
from backend.schemas import TravelTime

APARTMENT = (46.5598, 15.6385)
FERI = (46.5591, 15.6381)

SPAR = {
    "type": "node",
    "lat": 46.5605,
    "lon": 15.6390,
    "tags": {"shop": "supermarket", "name": "Spar"},
}
MERCATOR = {  # a building: coordinates are its centre
    "type": "way",
    "center": {"lat": 46.5650, "lon": 15.6450},
    "tags": {"shop": "supermarket", "name": "Mercator"},
}
BUS_STOP = {
    "type": "node",
    "lat": 46.5600,
    "lon": 15.6386,
    "tags": {"highway": "bus_stop"},
}
PHARMACY = {
    "type": "node",
    "lat": 46.5620,
    "lon": 15.6400,
    "tags": {"amenity": "pharmacy", "name": "Lekarna"},
}
BENCH = {"type": "node", "lat": 46.56, "lon": 15.64, "tags": {"amenity": "bench"}}
TIMES = [TravelTime(mode="walk", minutes=12), TravelTime(mode="bike", minutes=4)]
ELEMENTS = [SPAR, MERCATOR, BUS_STOP, PHARMACY, BENCH]


class Providers:
    """Mock Overpass and OpenRouteService; records every request."""

    def __init__(self, elements=ELEMENTS, overpass=None, ors=None):
        self.elements = elements
        self.overpass = overpass
        self.ors = ors
        self.requests = []

    def __call__(self, request):
        self.requests.append(request)
        if request.url.host == "overpass-api.de":
            if self.overpass:
                return self.overpass(request)
            return httpx.Response(200, json={"elements": self.elements})
        if self.ors:
            return self.ors(request)
        targets = len(json.loads(request.content)["destinations"])
        # Walking: 12 min and 900 m per target; cycling: 4 min.
        seconds = 240 if request.url.path.endswith("cycling-regular") else 720
        return httpx.Response(
            200,
            json={
                "durations": [[seconds] * targets],
                "distances": [[900.0 + i for i in range(targets)]],
            },
        )

    def ors_requests(self):
        return [r for r in self.requests if r.url.host == "api.heigit.org"]


@pytest.fixture(autouse=True)
def ors_key(monkeypatch):
    monkeypatch.setenv(ORS_KEY_ENV, "test-key")


def run(providers, destination=FERI):
    http = httpx.Client(transport=httpx.MockTransport(providers))
    return lookup(http, APARTMENT, destination)


def test_walking_and_cycling_minutes_to_the_destination():
    providers = Providers()
    result = run(providers)

    assert result.travel_times == TIMES
    assert result.travel_times_unavailable_reason is None
    walk, bike = providers.ors_requests()
    assert walk.url.path == "/openrouteservice/v2/matrix/foot-walking"
    assert bike.url.path == "/openrouteservice/v2/matrix/cycling-regular"
    assert walk.headers["Authorization"] == "test-key"
    # [longitude, latitude], apartment first
    assert json.loads(bike.content)["locations"] == [
        [15.6385, 46.5598],
        [15.6381, 46.5591],
    ]


def test_services_are_counted_per_category_with_the_walking_distance_to_the_nearest():
    providers = Providers()
    result = run(providers)

    by_category = {s.category: s for s in result.nearby_services}
    assert list(by_category) == ["grocery", "transit_stop", "pharmacy", "gym"]
    grocery = by_category["grocery"]
    assert grocery.count == 2
    assert grocery.nearest_name == "Spar"
    assert by_category["transit_stop"].count == 1
    assert by_category["transit_stop"].nearest_name is None
    assert by_category["gym"].count == 0
    assert by_category["gym"].nearest_name is None
    assert by_category["gym"].nearest_distance_m is None
    # One walking call: the destination, then each category's nearest place.
    walk = json.loads(providers.ors_requests()[0].content)
    assert walk["locations"][1:] == [
        [15.6381, 46.5591],
        [15.6390, 46.5605],
        [15.6386, 46.5600],
        [15.6400, 46.5620],
    ]
    assert [grocery.nearest_distance_m, by_category["pharmacy"].nearest_distance_m] == [
        901.0,
        903.0,
    ]


def test_overpass_query_covers_the_walking_radius():
    providers = Providers()
    run(providers)

    form = parse_qs(providers.requests[0].content.decode())
    assert "nwr(around:1000,46.5598,15.6385)" in form["data"][0]


def test_without_a_destination_travel_times_say_so_and_services_still_come():
    providers = Providers()
    result = run(providers, destination=None)

    assert result.travel_times is None
    assert result.travel_times_unavailable_reason == "destination_not_set"
    assert result.nearby_services[0].nearest_distance_m == 900.0
    assert len(providers.ors_requests()) == 1  # walking only


def test_with_nothing_nearby_and_no_destination_ors_is_not_called():
    providers = Providers(elements=[])
    result = run(providers, destination=None)

    assert [s.count for s in result.nearby_services] == [0, 0, 0, 0]
    assert providers.ors_requests() == []


def timing_out(request):
    raise httpx.ReadTimeout("too slow", request=request)


def failing(request):
    return httpx.Response(502)


def answering_html(request):
    return httpx.Response(200, text="<html>busy</html>")


def unroutable(request):
    return httpx.Response(200, json={"durations": [[None]], "distances": [[None]]})


CELJE = (46.2309, 15.2604)  # outside coverage, so not in the stored extract
FAR_SHOP = ["grocery", "Far", 46.5800, 15.6385]  # about 2.2 km north


@pytest.fixture
def extract(monkeypatch):
    """A small stored extract (#59) in place of backend/services.json."""
    cities = {
        "Maribor": [
            ["grocery", "Spar", 46.5605, 15.6390],
            FAR_SHOP,
            ["transit_stop", None, 46.5600, 15.6386],
        ],
        "Ljubljana": [],
    }
    monkeypatch.setattr(location, "services_extract", lambda: {"cities": cities})


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html])
def test_overpass_failure_falls_back_to_the_stored_extract(extract, handler):
    result = run(Providers(overpass=handler))

    by_category = {s.category: s for s in result.nearby_services}
    assert [(c, s.count, s.nearest_name) for c, s in by_category.items()] == [
        ("grocery", 1, "Spar"),  # the far shop is outside the walking radius
        ("transit_stop", 1, None),
        ("pharmacy", 0, None),
        ("gym", 0, None),
    ]
    assert by_category["grocery"].nearest_distance_m == 901.0
    assert result.nearby_services_unavailable_reason is None
    assert result.travel_times == TIMES


def test_the_stored_extract_is_not_cached_so_overpass_is_tried_again(extract):
    run(Providers(overpass=failing))
    result = run(Providers())

    assert result.nearby_services[0].count == 2  # Spar and Mercator, from Overpass


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html])
def test_overpass_failure_outside_the_extract_leaves_travel_times(extract, handler):
    http = httpx.Client(transport=httpx.MockTransport(Providers(overpass=handler)))
    result = lookup(http, CELJE, FERI)

    assert result.nearby_services is None
    assert result.nearby_services_unavailable_reason == "provider_unavailable"
    assert result.travel_times == TIMES


def test_stored_extract_has_places_of_every_category_in_both_cities():
    for city, places in location.services_extract()["cities"].items():
        assert {p[0] for p in places} == set(location.CATEGORIES), city


def assert_services_without_distances(result):
    by_category = {s.category: s for s in result.nearby_services}
    assert [(c, s.count, s.nearest_name) for c, s in by_category.items()] == [
        ("grocery", 2, "Spar"),
        ("transit_stop", 1, None),
        ("pharmacy", 1, "Lekarna"),
        ("gym", 0, None),
    ]
    assert all(s.nearest_distance_m is None for s in by_category.values())
    assert result.nearby_services_unavailable_reason is None


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html, unroutable])
def test_ors_failure_keeps_services_without_distances(handler):
    result = run(Providers(ors=handler))

    assert result.travel_times is None
    assert result.travel_times_unavailable_reason == "provider_unavailable"
    assert_services_without_distances(result)


def test_missing_ors_key_keeps_services_without_calling_ors(monkeypatch):
    monkeypatch.delenv(ORS_KEY_ENV)
    providers = Providers()
    result = run(providers)

    assert result.travel_times_unavailable_reason == "provider_unavailable"
    assert_services_without_distances(result)
    assert providers.ors_requests() == []


def test_attribution_names_both_providers():
    attribution = run(Providers()).attribution

    assert any("openrouteservice" in a for a in attribution)
    assert any("OpenStreetMap" in a for a in attribution)


def test_analyze_returns_location_results_in_camel_case(monkeypatch):
    mocked = httpx.Client(transport=httpx.MockTransport(Providers()))
    monkeypatch.setattr(location, "client", lambda: mocked)
    body = {
        "apartment": {
            "latitude": APARTMENT[0],
            "longitude": APARTMENT[1],
            "sizeM2": 45,
            "rooms": 2,
        },
        "preferences": {
            "destination": {"label": "FERI", "latitude": FERI[0], "longitude": FERI[1]}
        },
    }
    with TestClient(app) as client:
        response = client.post("/analyze", json=body)

    result = response.json()["location"]
    assert result["travelTimes"] == [
        {"mode": "walk", "minutes": 12.0},
        {"mode": "bike", "minutes": 4.0},
    ]
    assert result["travelTimesUnavailableReason"] is None
    assert result["nearbyServices"][0] == {
        "category": "grocery",
        "count": 2,
        "nearestName": "Spar",
        "nearestDistanceM": 901.0,
    }
    assert result["nearbyServicesUnavailableReason"] is None
    assert result["attribution"] == location.ATTRIBUTION
