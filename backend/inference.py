"""Issue #21: estimated rent from the production model (CONTEXT.md decision 6).

The artifact (ml/README.md) is loaded once at startup from the ROOMZY_MODEL
environment variable: a directory holding rent_model.joblib and
rent_model.json, or a release download URL such as
https://github.com/bagiicpp/roomzy/releases/download/model-pooled-2026-12-22
Unset means the repository's artifacts/ directory.
"""

import logging
import os
import tempfile
import urllib.error
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import numpy as np
import shap

from backend.schemas import (
    Apartment,
    EstimateUnavailableReason,
    Explanation,
    FeatureContribution,
    FeatureImportance,
    RentRange,
)
from ml import evaluate, train
from ml.combined import (
    COUNTRY,
    POOLED_FEATURES,
    QUANTILES,
    SINGLE,
    pooled_features,
    slovenian_rent,
)
from ml.poland import CITY_CENTRES, distance_km

MODEL_ENV = "ROOMZY_MODEL"
# Coverage: within this distance of a covered city's centre. The validation
# listings (#7) lie at most 3.4 km (Maribor) and 8.5 km (Ljubljana) from it.
COVERAGE_RADIUS_KM = 10.0

# Issue #33: the model inputs a student understands, grouped. `country` is not a
# group: see `explain`.
EXPLANATION_GROUPS = {
    "squareMeters": "Size",
    "rooms": "Rooms",
    "floor": "Floor",
    "floorCount": "Floor",
    "buildYear": "Building age",
    "hasBalcony": "Balcony and lift",
    "hasElevator": "Balcony and lift",
    "centreDistance": "Location",
    "collegeDistance": "Location",
}

logger = logging.getLogger(__name__)


@dataclass
class RentModel:
    model: object
    metadata: dict
    feature_importance: list[FeatureImportance]
    explainer: shap.TreeExplainer
    interval: dict | None = None  # quantile models (#32); None for older artifacts

    @property
    def version(self) -> str:
        return self.metadata["model_version"]

    @property
    def validation_mae_cents(self) -> int:
        return round(self.metadata["validation"]["mae_eur"] * 100)


def covered_city(latitude: float, longitude: float) -> str | None:
    """The covered city the coordinates are in, or None outside coverage."""
    for city, centre in CITY_CENTRES.items():
        if distance_km(latitude, longitude, centre) <= COVERAGE_RADIUS_KM:
            return city
    return None


def listing(apartment: Apartment, city: str) -> dict[str, str]:
    """The apartment in the #7 validation CSV format the ML code reads."""

    def text(value) -> str:
        return "" if value is None else str(value)

    def yes_no(code) -> str:
        value = apartment.amenities.get(code)
        return "" if value is None else "yes" if value else "no"

    return {
        "city": city,
        "size_m2": text(apartment.size_m2),
        "rooms": text(apartment.rooms),
        "floor": text(apartment.floor),
        "building_floors": text(apartment.building_floors),
        "year_built": text(apartment.year_built),
        "balcony": yes_no("balcony"),
        "lift": yes_no("lift"),
        "lat": text(apartment.latitude),
        "lon": text(apartment.longitude),
    }


def estimate_rent(
    model: RentModel | None, apartment: Apartment
) -> tuple[int | None, EstimateUnavailableReason | None]:
    """Estimated rent in EUR cents, or None and the reason it is unavailable."""
    city = covered_city(apartment.latitude, apartment.longitude)
    if city is None:
        return None, "outside_coverage"
    if model is None:
        return None, "model_unavailable"
    rent_eur = train.estimate_rent_eur(model.model, [listing(apartment, city)])[0]
    return round(float(rent_eur) * 100), None


def estimate_range(
    model: RentModel, apartment: Apartment, estimate_cents: int
) -> RentRange | None:
    """Likely range around the estimate (issue #32); None if the model has none.

    Call only when `estimate_rent` gave an estimate.
    """
    if model.interval is None:
        return None
    city = covered_city(apartment.latitude, apartment.longitude)
    listings = [listing(apartment, city)]
    low, high = (
        round(float(train.estimate_rent_eur(model.interval[q], listings)[0]) * 100)
        for q in QUANTILES
    )
    return RentRange(
        low_cents=min(low, estimate_cents), high_cents=max(high, estimate_cents)
    )


def explain(model: RentModel, apartment: Apartment, estimate_cents: int) -> Explanation:
    """Why the estimate is what it is: SHAP values of the pooled model, in EUR cents.

    Like `estimate_rent`, the apartment is predicted as Germany and as Poland and
    the two are averaged; SHAP values are additive and the steps after the model
    are linear (x median x size), so the averaged values scale to EUR and, with
    the base, add up to the estimate. The average `country` value has no meaning
    for a student, so it is folded into the base.
    """
    city = covered_city(apartment.latitude, apartment.longitude)
    listings = [listing(apartment, city)]
    values = np.mean(
        [
            model.explainer.shap_values(
                pooled_features(SINGLE[c].slovenian_features(listings), c)
            )[0]
            for c in COUNTRY
        ],
        axis=0,
    )
    by_feature = dict(zip(POOLED_FEATURES, values))
    to_cents = evaluate.CITY_MEDIAN_EUR_PER_M2[city] * apartment.size_m2 * 100
    base_cents = round(
        (model.explainer.expected_value[0] + by_feature.pop("country")) * to_cents
    )
    groups: dict[str, float] = {}
    for feature, value in by_feature.items():
        group = EXPLANATION_GROUPS[feature]
        groups[group] = groups.get(group, 0.0) + value * to_cents
    ranked = sorted(groups.items(), key=lambda x: abs(x[1]), reverse=True)
    contributions = [
        FeatureContribution(feature=name, contribution_cents=round(cents))
        for name, cents in ranked
    ]
    # The model's cent rounding goes into the largest item, so the sum is exact.
    contributions[0].contribution_cents += (
        estimate_cents - base_cents - sum(x.contribution_cents for x in contributions)
    )
    return Explanation(base_rent_cents=base_cents, contributions=contributions)


def feature_importance(model, repeats: int = 5) -> list[FeatureImportance]:
    """Permutation importance on the validation listings (#7).

    How much the MAE (EUR/month) grows when one model input is shuffled across
    the listings, as a share of the total over all inputs, largest first.
    `country` is left out: every listing is predicted as both countries.
    """
    listings = evaluate.load_listings()
    actual = np.array([int(x["asking_rent_cents"]) / 100 for x in listings])
    frames = {
        c: pooled_features(SINGLE[c].slovenian_features(listings), c) for c in COUNTRY
    }

    def mae(frames) -> float:
        relative = np.mean([model.predict(x) for x in frames.values()], axis=0)
        return float(np.mean(np.abs(slovenian_rent(relative, listings) - actual)))

    base = mae(frames)
    rng = np.random.default_rng(0)
    increase = {}
    for feature in POOLED_FEATURES:
        if feature == "country":
            continue
        increases = []
        for _ in range(repeats):
            order = rng.permutation(len(listings))
            shuffled = {
                c: x.assign(**{feature: x[feature].to_numpy()[order]})
                for c, x in frames.items()
            }
            increases.append(mae(shuffled) - base)
        increase[feature] = max(float(np.mean(increases)), 0.0)

    total = sum(increase.values()) or 1.0
    importance = [
        FeatureImportance(feature=f, importance=v / total) for f, v in increase.items()
    ]
    return sorted(importance, key=lambda x: x.importance, reverse=True)


def download(url: str) -> Path:
    """Download the artifact files from a release URL into a temporary directory.

    The interval file is optional: releases from before #32 do not have it.
    """
    directory = Path(tempfile.mkdtemp(prefix="roomzy-model-"))
    for name in (train.MODEL_FILE, train.METADATA_FILE):
        urllib.request.urlretrieve(f"{url.rstrip('/')}/{name}", directory / name)
    try:
        urllib.request.urlretrieve(
            f"{url.rstrip('/')}/{train.INTERVAL_FILE}",
            directory / train.INTERVAL_FILE,
        )
    except urllib.error.HTTPError as error:
        if error.code != 404:
            raise
        logger.warning("release %s has no likely-range models", url)
    return directory


def load(source: str | None = None) -> RentModel | None:
    """Load the artifact; None (model unavailable) if it is missing or broken."""
    source = source or os.environ.get(MODEL_ENV) or str(train.ARTIFACT_DIR)
    try:
        if source.startswith(("http://", "https://")):
            directory = download(source)
        else:
            directory = Path(source)
        model, metadata = train.load(directory)
        interval = train.load_interval(directory)
        if interval is not None and set(interval) != set(QUANTILES):
            logger.warning(
                "likely range unavailable: artifact has quantiles %s, expected %s",
                sorted(interval),
                QUANTILES,
            )
            interval = None
        rent_model = RentModel(
            model,
            metadata,
            feature_importance(model),
            shap.TreeExplainer(model),
            interval,
        )
    except Exception:
        logger.exception("rent model unavailable: could not load %s", source)
        return None
    logger.info("loaded rent model %s from %s", rent_model.version, source)
    return rent_model
