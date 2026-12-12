"""Issue #21: estimated rent from the production model (CONTEXT.md decision 6).

The artifact (ml/README.md) is loaded once at startup from the ROOMZY_MODEL
environment variable: a directory holding rent_model.joblib and
rent_model.json, or a release download URL such as
https://github.com/bagiicpp/roomzy/releases/download/model-pooled-2026-12-08
Unset means the repository's artifacts/ directory.
"""

import logging
import os
import tempfile
import urllib.request
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from backend.schemas import Apartment, EstimateUnavailableReason, FeatureImportance
from ml import evaluate, train
from ml.combined import (
    COUNTRY,
    POOLED_FEATURES,
    SINGLE,
    pooled_features,
    slovenian_rent,
)
from ml.poland import CITY_CENTRES, distance_km

MODEL_ENV = "ROOMZY_MODEL"
# Coverage: within this distance of a covered city's centre. The validation
# listings (#7) lie at most 3.4 km (Maribor) and 8.5 km (Ljubljana) from it.
COVERAGE_RADIUS_KM = 10.0

logger = logging.getLogger(__name__)


@dataclass
class RentModel:
    model: object
    metadata: dict
    feature_importance: list[FeatureImportance]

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
    """Download both artifact files from a release URL into a temporary directory."""
    directory = Path(tempfile.mkdtemp(prefix="roomzy-model-"))
    for name in (train.MODEL_FILE, train.METADATA_FILE):
        urllib.request.urlretrieve(f"{url.rstrip('/')}/{name}", directory / name)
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
        rent_model = RentModel(model, metadata, feature_importance(model))
    except Exception:
        logger.exception("rent model unavailable: could not load %s", source)
        return None
    logger.info("loaded rent model %s from %s", rent_model.version, source)
    return rent_model
