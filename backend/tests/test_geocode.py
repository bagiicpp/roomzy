from contextlib import contextmanager

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import geocode
from backend.geocode import ATTRIBUTION, ORS_KEY_ENV, USER_AGENT
from backend.location import client as location_client  # conftest patches the module
from backend.main import app
from backend.tests.test_location import ors_key  # noqa: F401 (autouse fixture)

FERI = {
    "type": "Feature",
    "properties": {
        "name": "FERI",
        "street": "Koroška cesta",
        "housenumber": "46",
        "city": "Maribor",
        "countrycode": "SI",
    },
    "geometry": {"type": "Point", "coordinates": [15.6380781, 46.5590902]},
}
CELJE_STREET = {
    "type": "Feature",
    "properties": {"street": "Mariborska cesta", "city": "Celje"},
    "geometry": {"type": "Point", "coordinates": [15.2604, 46.2309]},
}


@contextmanager
def client_with_photon(handler):
    """A test client whose Photon calls go to `handler` instead of the network."""
    with TestClient(app) as client:
        app.state.geocode_client = httpx.Client(transport=httpx.MockTransport(handler))
        yield client


@pytest.fixture
def photon_requests():
    return []


def answering(features, requests=None):
    def handler(request):
        if requests is not None:
            requests.append(request)
        return httpx.Response(
            200, json={"type": "FeatureCollection", "features": features}
        )

    return handler


def test_geocode_returns_label_coordinates_and_city(photon_requests):
    with client_with_photon(answering([FERI, CELJE_STREET], photon_requests)) as client:
        response = client.get("/geocode", params={"q": "Koroška 46"})

    assert response.status_code == 200
    assert response.json() == [
        {
            "label": "FERI, Koroška cesta 46, Maribor",
            "latitude": 46.5590902,
            "longitude": 15.6380781,
            "city": "Maribor",
        },
        # Celje is outside coverage
        {
            "label": "Mariborska cesta, Celje",
            "latitude": 46.2309,
            "longitude": 15.2604,
            "city": None,
        },
    ]
    assert photon_requests[0].headers["Authorization"] == "test-key"
    params = photon_requests[0].url.params
    assert params["q"] == "Koroška 46"
    assert (params["lat"], params["lon"]) == ("46.15", "14.99")  # Slovenia


def test_geocode_includes_osm_attribution():
    with client_with_photon(answering([FERI])) as client:
        response = client.get("/geocode", params={"q": "FERI"})

    assert response.headers["X-Attribution"] == ATTRIBUTION


def test_geocode_with_no_matches_is_an_empty_list():
    with client_with_photon(answering([])) as client:
        response = client.get("/geocode", params={"q": "xyzzy"})

    assert response.status_code == 200
    assert response.json() == []


def timing_out(request):
    raise httpx.ReadTimeout("Photon took too long", request=request)


def failing(request):
    return httpx.Response(502)


def answering_html(request):
    return httpx.Response(200, text="<html>maintenance</html>")


@pytest.mark.parametrize("handler", [timing_out, failing, answering_html])
def test_geocode_is_explicitly_unavailable_when_photon_fails(handler):
    with client_with_photon(handler) as client:
        response = client.get("/geocode", params={"q": "FERI"})

    assert response.status_code == 503
    assert response.json() == {"detail": "geocoder_unavailable"}


def test_geocode_is_explicitly_unavailable_without_a_key(monkeypatch, photon_requests):
    monkeypatch.delenv(ORS_KEY_ENV)
    with client_with_photon(answering([FERI], photon_requests)) as client:
        response = client.get("/geocode", params={"q": "FERI"})

    assert response.status_code == 503
    assert photon_requests == []


def test_geocode_needs_a_query():
    with client_with_photon(answering([FERI])) as client:
        response = client.get("/geocode", params={"q": ""})

    assert response.status_code == 422


@pytest.mark.parametrize("client", [geocode.client, location_client])
def test_provider_requests_identify_the_app(client):
    with client() as http:
        assert http.headers["User-Agent"] == USER_AGENT
