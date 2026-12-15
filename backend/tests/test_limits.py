"""Issue #39: caching, time budget and rate limits."""

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from starlette.requests import Request

from backend import location
from backend.cache import TTLCache
from backend.main import ANALYZE_PER_MINUTE, app
from backend.ratelimit import RateLimiter, client_id
from backend.tests.test_geocode import FERI as FERI_FEATURE
from backend.tests.test_geocode import answering, client_with_photon
from backend.tests.test_location import (  # noqa: F401 (ors_key: autouse fixture)
    APARTMENT,
    TIMES,
    Providers,
    ors_key,
    run,
)


class Clock:
    def __init__(self, now=1000.0):
        self.now = now

    def __call__(self):
        return self.now


def test_cache_fetches_once_until_the_ttl_runs_out():
    clock = Clock()
    cache = TTLCache(ttl_seconds=60, clock=clock)
    calls = []
    fetch = lambda: calls.append(1) or len(calls)

    assert cache.get_or_fetch("k", fetch) == 1
    assert cache.get_or_fetch("k", fetch) == 1
    clock.now += 61
    assert cache.get_or_fetch("k", fetch) == 2


def test_cache_does_not_keep_failures():
    cache = TTLCache(ttl_seconds=60)

    def failing():
        raise ValueError("provider down")

    with pytest.raises(ValueError):
        cache.get_or_fetch("k", failing)
    assert cache.get_or_fetch("k", lambda: "ok") == "ok"


def test_cache_drops_the_least_recently_used_past_its_size():
    cache = TTLCache(ttl_seconds=60, max_entries=2)
    cache.get_or_fetch("a", lambda: 1)
    cache.get_or_fetch("b", lambda: 2)
    cache.get_or_fetch("a", lambda: 1)  # a is now the most recent
    cache.get_or_fetch("c", lambda: 3)

    assert list(cache.entries) == ["a", "c"]


def test_repeated_lookup_is_served_from_the_cache():
    providers = Providers()
    first = run(providers)
    calls = len(providers.requests)
    second = run(providers)

    assert second == first
    assert len(providers.requests) == calls


def test_a_failed_overpass_call_is_retried_next_time():
    run(Providers(overpass=lambda r: httpx.Response(429)))
    result = run(Providers())

    assert result.nearby_services is not None


@pytest.mark.parametrize("status", [429, 503])
def test_provider_refusing_is_provider_unavailable(status):
    result = run(Providers(ors=lambda r: httpx.Response(status)))

    assert result.travel_times_unavailable_reason == "provider_unavailable"


def test_spent_time_budget_skips_the_remaining_calls(monkeypatch):
    clock = Clock()
    monkeypatch.setattr(location.time, "monotonic", clock)

    def slow_overpass(request):
        clock.now += location.BUDGET_SECONDS + 1
        return httpx.Response(200, json={"elements": []})

    providers = Providers(overpass=slow_overpass)
    result = run(providers)

    assert result.nearby_services is not None  # answered, just slowly
    assert result.travel_times is None
    assert result.travel_times_unavailable_reason == "provider_unavailable"
    assert providers.ors_requests() == []


def test_calls_get_only_the_time_left_in_the_budget(monkeypatch):
    clock = Clock()
    monkeypatch.setattr(location.time, "monotonic", clock)
    timeouts = []

    def recording(request):
        timeouts.append(request.extensions["timeout"]["read"])
        clock.now += 6
        return Providers()(request)

    assert run(recording).travel_times == TIMES
    # Overpass gets the full per-call timeout, then 15 - 6 = 9 s and 3 s are left
    assert timeouts == [location.TIMEOUT_SECONDS, 9.0, 3.0]


def test_geocode_repeats_any_case_are_served_from_the_cache():
    requests = []
    with client_with_photon(answering([FERI_FEATURE], requests)) as client:
        first = client.get("/geocode", params={"q": "Koroška cesta"})
        second = client.get("/geocode", params={"q": "  koroška  CESTA"})

    assert second.json() == first.json()
    assert len(requests) == 1


def test_limiter_refuses_past_the_limit_until_the_next_window():
    clock = Clock(now=120.0)
    limiter = RateLimiter(limit=2, window_seconds=60, clock=clock)
    limiter.check("a")
    limiter.check("a")
    limiter.check("b")  # another client has its own count

    clock.now = 150.0
    with pytest.raises(HTTPException) as refused:
        limiter.check("a")
    assert refused.value.status_code == 429
    assert refused.value.detail == "rate_limited"
    assert refused.value.headers["Retry-After"] == "30"

    clock.now = 180.0
    limiter.check("a")


def request_from(headers, host="10.0.0.1"):
    scope = {
        "type": "http",
        "headers": [(k.lower().encode(), v.encode()) for k, v in headers.items()],
        "client": (host, 1234),
    }
    return Request(scope)


def test_client_is_the_first_forwarded_address():
    request = request_from({"X-Forwarded-For": "203.0.113.7, 10.1.2.3"})

    assert client_id(request) == "203.0.113.7"
    assert client_id(request_from({})) == "10.0.0.1"


def test_analyze_answers_429_past_the_limit():
    body = {
        "apartment": {
            "latitude": APARTMENT[0],
            "longitude": APARTMENT[1],
            "sizeM2": 45,
            "rooms": 2,
        }
    }
    with TestClient(app) as client:
        statuses = [
            client.post("/analyze", json=body).status_code
            for _ in range(ANALYZE_PER_MINUTE + 1)
        ]

    assert statuses[:-1] == [200] * ANALYZE_PER_MINUTE
    assert statuses[-1] == 429
