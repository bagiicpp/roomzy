import json
from urllib.parse import parse_qs

import httpx
import pytest

from backend import location
from backend.location import ORS_KEY_ENV, Place, lookup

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
        return [r for r in self.requests if r.url.host == "api.openrouteservice.org"]


@pytest.fixture(autouse=True)
def ors_key(monkeypatch):
    monkeypatch.setenv(ORS_KEY_ENV, "test-key")


def run(providers, destination=FERI):
    http = httpx.Client(transport=httpx.MockTransport(providers))
    return lookup(http, APARTMENT, destination)


def test_walking_and_cycling_minutes_to_the_destination():
    providers = Providers()
    result = run(providers)

    assert result.travel_minutes == {"walk": 12.0, "bike": 4.0}
    assert result.travel_times_unavailable_reason is None
    walk, bike = providers.ors_requests()
    assert walk.url.path == "/v2/matrix/foot-walking"
    assert bike.url.path == "/v2/matrix/cycling-regular"
    assert walk.headers["Authorization"] == "test-key"
    # [longitude, latitude], apartment first
    assert json.loads(bike.content)["locations"] == [
        [15.6385, 46.5598],
        [15.6381, 46.5591],
    ]


def test_services_are_counted_per_category_with_the_walking_distance_to_the_nearest():
    providers = Providers()
    result = run(providers)

    by_category = {s.category: s for s in result.services}
    assert list(by_category) == ["grocery", "transit_stop", "pharmacy", "gym"]
    grocery = by_category["grocery"]
    assert grocery.count == 2
    assert grocery.nearest == Place("Spar", (46.5605, 15.6390))
    assert by_category["transit_stop"].count == 1
    assert by_category["transit_stop"].nearest.name is None
    assert by_category["gym"].count == 0
    assert by_category["gym"].nearest is None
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

    assert result.travel_minutes is None
    assert result.travel_times_unavailable_reason == "destination_not_set"
    assert result.services[0].nearest_distance_m == 900.0
    assert len(providers.ors_requests()) == 1  # walking only


def test_with_nothing_nearby_and_no_destination_ors_is_not_called():
    providers = Providers(elements=[])
    result = run(providers, destination=None)

    assert [s.count for s in result.services] == [0, 0, 0, 0]
    assert providers.ors_requests() == []


def timing_out(request):
    raise httpx.ReadTimeout("too slow", request=request)


def failing(request):
    return httpx.Response(502)


def answering_html(request):
    return httpx.Response(200, text="<html>busy</html>")


def unroutable(request):
    return httpx.Response(200, json={"durations": [[None]], "distances": [[None]]})


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html])
def test_overpass_failure_leaves_travel_times(handler):
    result = run(Providers(overpass=handler))

    assert result.services is None
    assert result.services_unavailable_reason == "provider_unavailable"
    assert result.travel_minutes == {"walk": 12.0, "bike": 4.0}


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html, unroutable])
def test_ors_failure_makes_both_unavailable(handler):
    result = run(Providers(ors=handler))

    assert result.travel_minutes is None
    assert result.travel_times_unavailable_reason == "provider_unavailable"
    assert result.services is None
    assert result.services_unavailable_reason == "provider_unavailable"


def test_missing_ors_key_is_unavailable_without_calling_ors(monkeypatch):
    monkeypatch.delenv(ORS_KEY_ENV)
    providers = Providers()
    result = run(providers)

    assert result.travel_times_unavailable_reason == "provider_unavailable"
    assert providers.ors_requests() == []


def test_attribution_names_both_providers():
    assert any("openrouteservice" in a for a in location.ATTRIBUTION)
    assert any("OpenStreetMap" in a for a in location.ATTRIBUTION)
