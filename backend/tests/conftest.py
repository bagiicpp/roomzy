import httpx
import pytest

from backend import location


def offline(request):
    raise httpx.ConnectError("tests never reach the network", request=request)


@pytest.fixture(autouse=True)
def no_location_network(monkeypatch):
    """POST /analyze calls Overpass and OpenRouteService; tests mock them instead."""
    monkeypatch.setattr(
        location, "client", lambda: httpx.Client(transport=httpx.MockTransport(offline))
    )
