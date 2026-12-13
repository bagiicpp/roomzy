"""Suitability score v1 (issue #22).

Each score component is 0-10; the suitability score is their weighted mean.
Default weights: affordability 30, location 30, size 20, amenities 20. The
student can change them (Preferences.weights, relative, 0-100); a component left
out keeps its default.

- Affordability: asking rent vs budget. 10 at or under budget, linear to 0 at
  130 % of budget.
- Location: fastest travel time to the destination. 10 at 10 minutes or less,
  linear to 0 at 45 minutes or more.
- Size: distance from the target m2, softer above the target than below it.
  10 at the target; linear to 0 at 50 % below it or at 100 % above it.
- Amenities: share of the desired amenities the apartment has. An amenity the
  apartment leaves out is unknown and is left out of the share.

A preference the student didn't set, or missing input, makes that component
unavailable (null value, with its reason). Unavailable components are dropped
and the remaining weights renormalised to sum to 1, so ScoreComponent.weight
is the weight actually used (0 when unavailable); a missing input is never
scored as 0. With no component available, or the available weights all 0, the
score is null.

The rent difference (asking minus estimated rent) is returned next to the
score, not inside it.
"""

from backend.schemas import (
    Apartment,
    ComponentUnavailableReason,
    LocationResults,
    Preferences,
    ScoreComponent,
    Suitability,
)

WEIGHTS = {"affordability": 30, "location": 30, "size": 20, "amenities": 20}

Result = float | ComponentUnavailableReason  # a value, or why there is none


def ramp(x: float, full: float, zero: float) -> float:
    """10 at `full`, 0 at `zero`, linear in between and clamped outside."""
    return max(0.0, min(10.0, 10 * (zero - x) / (zero - full)))


def affordability(asking_rent_cents: int | None, budget_cents: int | None) -> Result:
    if budget_cents is None:
        return "preference_not_set"
    if asking_rent_cents is None:
        return "data_unavailable"
    return ramp(asking_rent_cents / budget_cents, 1.0, 1.3)


def location(results: LocationResults, destination_set: bool) -> Result:
    if not destination_set:
        return "preference_not_set"
    if not results.travel_times:
        return "data_unavailable"
    return ramp(min(t.minutes for t in results.travel_times), 10, 45)


def size(size_m2: float, target_m2: float | None) -> Result:
    if target_m2 is None:
        return "preference_not_set"
    if size_m2 < target_m2:
        return ramp(size_m2 / target_m2, 1.0, 0.5)
    return ramp(size_m2 / target_m2, 1.0, 2.0)


def amenities(have: dict[str, bool], desired: list[str]) -> Result:
    if not desired:
        return "preference_not_set"
    known = [code for code in desired if code in have]
    if not known:
        return "data_unavailable"
    return 10 * sum(have[code] for code in known) / len(known)


def suitability(
    apartment: Apartment, preferences: Preferences, results: LocationResults
) -> Suitability:
    results_by_name = {
        "affordability": affordability(
            apartment.asking_rent_cents, preferences.budget_cents
        ),
        "location": location(results, preferences.destination is not None),
        "size": size(apartment.size_m2, preferences.target_size_m2),
        "amenities": amenities(apartment.amenities, preferences.amenities),
    }
    weights = WEIGHTS | preferences.weights
    total = sum(weights[n] for n, r in results_by_name.items() if isinstance(r, float))
    components = [
        ScoreComponent(name=n, value=r, weight=weights[n] / total if total else 0)
        if isinstance(r, float)
        else ScoreComponent(name=n, value=None, weight=0, unavailable_reason=r)
        for n, r in results_by_name.items()
    ]
    score = sum(c.value * c.weight for c in components if c.value is not None)
    # min: float rounding can land a hair above 10
    return Suitability(score=min(10, score) if total else None, components=components)
