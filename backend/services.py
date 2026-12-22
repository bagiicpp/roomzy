"""Issue #59: write the stored extract of nearby services for Maribor and Ljubljana.

    uv run python -m backend.services [overpass-url]

Fetches every place of location.CATEGORIES within the coverage radius plus the
walking radius of each covered city's centre, and writes backend/services.json.
location.py reads it when Overpass fails. Rerun to refresh the extract; a public
mirror such as https://overpass.kumi.systems/api/interpreter works when
overpass-api.de is at capacity.
"""

import json
import sys
from datetime import date

import httpx

from backend import location
from backend.inference import COVERAGE_RADIUS_KM
from ml.poland import CITY_CENTRES

TIMEOUT_SECONDS = 120.0


def fetch_city(http: httpx.Client, url: str, centre: location.Point) -> list[list]:
    """[category, name, latitude, longitude] per place, sorted for stable diffs."""
    radius_m = int(COVERAGE_RADIUS_KM * 1000) + location.WALKING_RADIUS_M
    response = http.post(
        url,
        data={"data": location.overpass_query(centre, radius_m, TIMEOUT_SECONDS)},
    )
    response.raise_for_status()
    answer = response.json()
    if "remark" in answer:  # the server gave up part way, e.g. on its timeout
        raise RuntimeError(f"incomplete answer from {url}: {answer['remark']}")
    places = []
    for element in answer["elements"]:
        category = location.category(element.get("tags", {}))
        if category:
            place = location.place(element)
            latitude, longitude = (round(x, 6) for x in place.point)
            places.append([category, place.name, latitude, longitude])
    return sorted(places, key=lambda p: (p[0], p[2], p[3], p[1] or ""))


def main() -> None:
    url = sys.argv[1] if len(sys.argv) > 1 else location.OVERPASS_URL
    with httpx.Client(
        timeout=TIMEOUT_SECONDS, headers={"User-Agent": location.USER_AGENT}
    ) as http:
        cities = {city: fetch_city(http, url, c) for city, c in CITY_CENTRES.items()}
    extract = {
        "fetched": date.today().isoformat(),
        "source": url,
        "attribution": "(c) OpenStreetMap contributors, ODbL",
        "cities": cities,
    }
    text = json.dumps(extract, ensure_ascii=False, separators=(",", ":"))
    # One place per line, so a refresh shows up as a readable diff.
    text = text.replace("],[", "],\n[")
    location.EXTRACT_PATH.write_text(text + "\n", encoding="utf-8")
    for city, places in cities.items():
        print(f"{city}: {len(places)} places")


if __name__ == "__main__":
    main()
