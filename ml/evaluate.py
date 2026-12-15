"""Shared scoring on the Slovenian validation listings (issue #7).

Every rent model is scored here the same way: MAE (EUR/month) and MAPE per
city, next to a baseline of city median EUR/m2 x apartment size. Use these
listings only for final scores, never to choose models.
"""

import csv
from pathlib import Path

VALIDATION_CSV = Path(__file__).parent / "validation_listings.csv"

COLUMNS = [
    "city",
    "url",
    "date_seen",
    "asking_rent_cents",
    "size_m2",
    "rooms",
    "floor",
    "building_floors",
    "year_built",
    "balcony",
    "lift",
    "lat",
    "lon",
]

# Median advertised rent, EUR/m2 per month, from UIRS's comparison of rental
# ads with ETN for October-December 2024.
CITY_MEDIAN_EUR_PER_M2 = {"Maribor": 11.28, "Ljubljana": 17.82}


def load_listings(path: Path = VALIDATION_CSV) -> list[dict[str, str]]:
    """Read the validation listings; unknown values stay as empty strings."""
    with open(path, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != COLUMNS:
            raise ValueError(f"expected columns {COLUMNS}, got {reader.fieldnames}")
        return list(reader)


def baseline_rent_eur(city: str, size_m2: float) -> float:
    """Estimated rent from the city median alone: median EUR/m2 x size."""
    return CITY_MEDIAN_EUR_PER_M2[city] * size_m2


def score(
    listings: list[dict[str, str]], estimated_rent_eur: list[float]
) -> dict[str, dict[str, float]]:
    """Score estimates (EUR/month, same order as listings) per city.

    Returns, per city: n, mae_eur, mape and the same two metrics for the
    median baseline. MAPE is a fraction (0.12 means 12 %).
    """
    if len(listings) != len(estimated_rent_eur):
        raise ValueError("need exactly one estimate per listing")

    errors: dict[str, dict[str, list[float]]] = {}
    for listing, estimate in zip(listings, estimated_rent_eur):
        city = listing["city"]
        actual = int(listing["asking_rent_cents"]) / 100
        baseline = baseline_rent_eur(city, float(listing["size_m2"]))
        e = errors.setdefault(city, {"model": [], "baseline": [], "actual": []})
        e["model"].append(abs(estimate - actual))
        e["baseline"].append(abs(baseline - actual))
        e["actual"].append(actual)

    results = {}
    for city, e in errors.items():
        n = len(e["actual"])
        results[city] = {
            "n": n,
            "mae_eur": sum(e["model"]) / n,
            "mape": sum(err / a for err, a in zip(e["model"], e["actual"])) / n,
            "baseline_mae_eur": sum(e["baseline"]) / n,
            "baseline_mape": sum(err / a for err, a in zip(e["baseline"], e["actual"]))
            / n,
        }
    return results


def interval_coverage(actual, low, high) -> float:
    """Share of actual values inside [low, high] (issue #32)."""
    inside = [lo <= a <= hi for a, lo, hi in zip(actual, low, high, strict=True)]
    return sum(inside) / len(inside)
