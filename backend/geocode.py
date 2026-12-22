"""Address autocomplete through Photon (issue #23).

Photon is OSM-based and, unlike Nominatim, allows autocomplete. We use the one
OpenRouteService hosts (key in ORS_API_KEY): photon.komoot.io refuses connections
from Render (#95). Proxying it here keeps the provider swappable in one place.
"""

import logging
import os

import httpx

from backend.cache import TTLCache
from backend.inference import covered_city
from backend.schemas import GeocodeResult

ORS_KEY_ENV = "ORS_API_KEY"
PHOTON_URL = "https://api.heigit.org/photon/v1/api"
# Overpass answers httpx's default User-Agent with 406 (#57).
USER_AGENT = "Roomzy/1.0"
TIMEOUT_SECONDS = 5.0
LIMIT = 5
# Results near Slovenia's centre rank first; others are still returned.
SLOVENIA_CENTRE = (46.15, 14.99)
# Photon serves OpenStreetMap data (ODbL), so the app has to show this.
# ASCII, since it travels as a header and clients reject other bytes there.
ATTRIBUTION = "(c) OpenStreetMap contributors"
# Issue #39: the free quota is 3,000 searches a day; addresses rarely change.
CACHE = TTLCache(ttl_seconds=7 * 24 * 3600)

logger = logging.getLogger(__name__)


class GeocoderUnavailable(Exception):
    """Photon timed out, failed, answered with something unusable or has no key."""


def client() -> httpx.Client:
    return httpx.Client(timeout=TIMEOUT_SECONDS, headers={"User-Agent": USER_AGENT})


def search(http: httpx.Client, query: str) -> list[GeocodeResult]:
    """Photon's results for the query; the same query (any case) is cached."""
    key = " ".join(query.lower().split())
    return CACHE.get_or_fetch(key, lambda: fetch(http, query))


def fetch(http: httpx.Client, query: str) -> list[GeocodeResult]:
    key = os.environ.get(ORS_KEY_ENV)
    if not key:
        logger.warning("Photon unavailable: %s is not set", ORS_KEY_ENV)
        raise GeocoderUnavailable
    latitude, longitude = SLOVENIA_CENTRE
    params = {"q": query, "limit": LIMIT, "lat": latitude, "lon": longitude}
    try:
        response = http.get(PHOTON_URL, params=params, headers={"Authorization": key})
        response.raise_for_status()
        return [result(feature) for feature in response.json()["features"]]
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        logger.warning("Photon unavailable", exc_info=True)
        raise GeocoderUnavailable from error


def result(feature: dict) -> GeocodeResult:
    longitude, latitude = feature["geometry"]["coordinates"]
    return GeocodeResult(
        label=label(feature["properties"]),
        latitude=latitude,
        longitude=longitude,
        city=covered_city(latitude, longitude),
    )


def label(properties: dict) -> str:
    """E.g. "Koroška cesta 46, Maribor", led by the place's name if it has one."""
    street = " ".join(
        part
        for part in (properties.get("street"), properties.get("housenumber"))
        if part
    )
    parts = []
    for part in (properties.get("name"), street, properties.get("city")):
        if part and part not in parts:
            parts.append(part)
    return ", ".join(parts)
