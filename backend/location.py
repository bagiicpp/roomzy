"""Issue #28: travel times and nearby services for an Analysis.

Travel times: walking and cycling from the apartment to the preferred
destination, from the OpenRouteService matrix API (key in ORS_API_KEY).

Nearby services: OpenStreetMap places from Overpass within WALKING_RADIUS_M
(straight line) of the apartment, counted per category. The nearest of each
category (straight line) gets its walking distance from OpenRouteService.

Issue #39: answers are cached for a day (the places and routes barely change),
and one lookup spends about BUDGET_SECONDS on providers: each call's timeouts
shrink to what is left of the budget, and once it is spent the remaining calls
are skipped and reported as provider_unavailable. Not a hard cap: httpx applies
a timeout per phase (connect, each read), so a provider that trickles its answer
in slowly can run past it.

Issue #59: when Overpass fails, nearby services in Maribor and Ljubljana come
from a stored extract (services.json, written by `python -m backend.services`)
instead. It is not cached, so Overpass is tried again on the next request.
"""

import json
import logging
import os
import time
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import httpx

from backend.cache import TTLCache, rounded
from backend.geocode import USER_AGENT
from backend.inference import covered_city
from backend.schemas import LocationResults, NearbyService, TravelTime
from ml.poland import distance_km

ORS_KEY_ENV = "ORS_API_KEY"
ORS_MATRIX_URL = "https://api.heigit.org/openrouteservice/v2/matrix/{profile}"
OVERPASS_URL = "https://overpass-api.de/api/interpreter"
EXTRACT_PATH = Path(__file__).parent / "services.json"
TIMEOUT_SECONDS = 10.0  # one provider call
BUDGET_SECONDS = 15.0  # all provider calls of one lookup, roughly
CACHE_SECONDS = 24 * 3600
OVERPASS_CACHE = TTLCache(CACHE_SECONDS)
ORS_CACHE = TTLCache(CACHE_SECONDS)
WALKING_RADIUS_M = 1000  # about a 12-minute walk
# Both providers serve OpenStreetMap data, so the app has to show these.
ATTRIBUTION = [
    "(c) openrouteservice.org by HeiGIT",
    "(c) OpenStreetMap contributors",
]
CATEGORIES = ("grocery", "transit_stop", "pharmacy", "gym")
GROCERY_SHOPS = ("supermarket", "convenience", "greengrocer")
RAIL_STOPS = ("tram_stop", "station", "halt")

Point = tuple[float, float]  # latitude, longitude

logger = logging.getLogger(__name__)


class ProviderUnavailable(Exception):
    """A provider timed out, failed, answered with something unusable or has no key."""


@dataclass
class Place:
    name: str | None
    point: Point


@dataclass
class Service:
    category: str
    count: int
    nearest: Place | None
    nearest_distance_m: float | None = None  # walking


def client() -> httpx.Client:
    return httpx.Client(timeout=TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT})


def time_left(deadline: float) -> float:
    """Timeout for the next provider call; raises once the budget is spent."""
    left = deadline - time.monotonic()
    if left <= 0:
        raise ProviderUnavailable("time budget for this lookup is spent")
    return min(left, TIMEOUT_SECONDS)


def lookup(
    http: httpx.Client, apartment: Point, destination: Point | None
) -> LocationResults:
    deadline = time.monotonic() + BUDGET_SECONDS
    try:
        services, services_reason = nearby_services(http, apartment, deadline), None
    except ProviderUnavailable:
        logger.warning("nearby services unavailable", exc_info=True)
        services, services_reason = None, "provider_unavailable"
    with_nearest = [s for s in services or [] if s.nearest]

    travel_times = None
    travel_times_reason = None if destination else "destination_not_set"
    try:
        walk_to = ([destination] if destination else []) + [
            s.nearest.point for s in with_nearest
        ]
        if walk_to:
            walk = matrix(http, "foot-walking", apartment, walk_to, deadline)
            for service, distance in zip(
                with_nearest, walk["distances"][len(walk_to) - len(with_nearest) :]
            ):
                service.nearest_distance_m = distance
        if destination:
            bike = matrix(http, "cycling-regular", apartment, [destination], deadline)
            travel_times = [
                TravelTime(mode="walk", minutes=walk["durations"][0] / 60),
                TravelTime(mode="bike", minutes=bike["durations"][0] / 60),
            ]
    except ProviderUnavailable:
        logger.warning("OpenRouteService unavailable", exc_info=True)
        if destination:
            travel_times_reason = "provider_unavailable"
    return LocationResults(
        travel_times=travel_times,
        travel_times_unavailable_reason=travel_times_reason,
        nearby_services=None if services is None else [result(s) for s in services],
        nearby_services_unavailable_reason=services_reason,
        attribution=ATTRIBUTION,
    )


def result(service: Service) -> NearbyService:
    return NearbyService(
        category=service.category,
        count=service.count,
        nearest_name=service.nearest.name if service.nearest else None,
        nearest_distance_m=service.nearest_distance_m,
    )


def matrix(
    http: httpx.Client,
    profile: str,
    origin: Point,
    targets: list[Point],
    deadline: float,
) -> dict[str, list[float]]:
    """Seconds and metres from origin to each target, in order."""
    key = os.environ.get(ORS_KEY_ENV)
    if not key:
        raise ProviderUnavailable(f"{ORS_KEY_ENV} is not set")
    return ORS_CACHE.get_or_fetch(
        (profile, rounded(origin), tuple(rounded(t) for t in targets)),
        lambda: fetch_matrix(http, profile, origin, targets, key, deadline),
    )


def fetch_matrix(
    http: httpx.Client,
    profile: str,
    origin: Point,
    targets: list[Point],
    key: str,
    deadline: float,
) -> dict[str, list[float]]:
    body = {
        "locations": [[lon, lat] for lat, lon in [origin, *targets]],
        "sources": [0],
        "destinations": list(range(1, len(targets) + 1)),
        "metrics": ["duration", "distance"],
    }
    try:
        response = http.post(
            ORS_MATRIX_URL.format(profile=profile),
            json=body,
            headers={"Authorization": key},
            timeout=time_left(deadline),
        )
        response.raise_for_status()
        data = response.json()
        result = {m: data[m][0] for m in ("durations", "distances")}
    except (httpx.HTTPError, ValueError, KeyError, TypeError, IndexError) as error:
        raise ProviderUnavailable from error
    # null where no route was found
    if any(v is None for values in result.values() for v in values):
        raise ProviderUnavailable("no route to a target")
    return result


def nearby_services(
    http: httpx.Client, apartment: Point, deadline: float
) -> list[Service]:
    """Count and nearest place (straight line) per category, in CATEGORIES order."""
    try:
        places = OVERPASS_CACHE.get_or_fetch(
            rounded(apartment), lambda: fetch_places(http, apartment, deadline)
        )
    except ProviderUnavailable:
        logger.warning("Overpass unavailable, using the stored extract", exc_info=True)
        places = stored_places(apartment)
    services = []
    for name in CATEGORIES:
        found = [p for c, p in places if c == name]
        nearest = min(
            found, key=lambda p: distance_km(*apartment, p.point), default=None
        )
        services.append(Service(name, len(found), nearest))
    return services


def fetch_places(
    http: httpx.Client, apartment: Point, deadline: float
) -> list[tuple[str, Place]]:
    """(category, place) for each Overpass element in a category."""
    try:
        response = http.post(
            OVERPASS_URL,
            data={"data": overpass_query(apartment)},
            timeout=time_left(deadline),
        )
        response.raise_for_status()
        elements = response.json()["elements"]
        return [
            (category(e.get("tags", {})), place(e))
            for e in elements
            if category(e.get("tags", {}))
        ]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        raise ProviderUnavailable from error


def stored_places(apartment: Point) -> list[tuple[str, Place]]:
    """(category, place) within WALKING_RADIUS_M, from the extract of the city."""
    city = covered_city(*apartment)
    if city is None:
        raise ProviderUnavailable("Overpass failed and there is no extract here")
    return [
        (c, Place(name, (lat, lon)))
        for c, name, lat, lon in services_extract()["cities"][city]
        if distance_km(*apartment, (lat, lon)) * 1000 <= WALKING_RADIUS_M
    ]


@cache
def services_extract() -> dict:
    return json.loads(EXTRACT_PATH.read_text(encoding="utf-8"))


def overpass_query(
    apartment: Point,
    radius_m: int = WALKING_RADIUS_M,
    timeout_seconds: float = TIMEOUT_SECONDS,
) -> str:
    latitude, longitude = apartment
    around = f"around:{radius_m},{latitude},{longitude}"
    filters = [
        f'shop~"^({"|".join(GROCERY_SHOPS)})$"',
        "amenity=pharmacy",
        "leisure=fitness_centre",
        "highway=bus_stop",
        f'railway~"^({"|".join(RAIL_STOPS)})$"',
    ]
    union = "".join(f"nwr({around})[{f}];" for f in filters)
    return f"[out:json][timeout:{int(timeout_seconds)}];({union});out center;"


def category(tags: dict) -> str | None:
    if tags.get("shop") in GROCERY_SHOPS:
        return "grocery"
    if tags.get("amenity") == "pharmacy":
        return "pharmacy"
    if tags.get("leisure") == "fitness_centre":
        return "gym"
    if tags.get("highway") == "bus_stop" or tags.get("railway") in RAIL_STOPS:
        return "transit_stop"
    return None


def place(element: dict) -> Place:
    """A node has coordinates; a way or relation has its centre (`out center`)."""
    position = element.get("center", element)
    return Place(
        element.get("tags", {}).get("name"), (position["lat"], position["lon"])
    )
