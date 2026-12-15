import httpx
import pytest

from backend import geocode, location


def offline(request):
    raise httpx.ConnectError("tests never reach the network", request=request)


@pytest.fixture(autouse=True)
def no_location_network(monkeypatch):
    """POST /analyze calls Overpass and OpenRouteService; tests mock them instead."""
    monkeypatch.setattr(
        location, "client", lambda: httpx.Client(transport=httpx.MockTransport(offline))
    )


@pytest.fixture(autouse=True)
def empty_caches():
    """Provider answers are cached across requests (#39); tests start empty."""
    for cache in (location.OVERPASS_CACHE, location.ORS_CACHE, geocode.CACHE):
        cache.clear()
