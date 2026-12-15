import pytest
from fastapi.testclient import TestClient

from backend.inference import MODEL_ENV, covered_city
from backend.main import app
from ml.combined import POOLED_FEATURES, fit_interval
from ml.tests.test_combined import frame
from ml.train import save, train

MARIBOR_APARTMENT = {
    "latitude": 46.5598,
    "longitude": 15.6385,
    "sizeM2": 45,
    "rooms": 2,
    "floor": 3,
    "buildingFloors": 5,
    "yearBuilt": 1978,
    "askingRentCents": 55000,
    "amenities": {"balcony": True, "lift": False},
}
CELJE = {"latitude": 46.2309, "longitude": 15.2604}


@pytest.fixture(scope="module")
def fake_artifact(tmp_path_factory):
    """A small model trained on synthetic rows, saved like the real artifact."""
    directory = tmp_path_factory.mktemp("artifact")
    model = train({"DE": frame("DE", 200, 10.0), "PL": frame("PL", 200, 50.0)})
    save(model, {"model_version": "test", "validation": {"mae_eur": 78.753}}, directory)
    return directory


@pytest.fixture(scope="module")
def artifact_with_range(tmp_path_factory):
    """Like fake_artifact, plus the likely-range quantile models (#32)."""
    directory = tmp_path_factory.mktemp("artifact")
    data = {"DE": frame("DE", 200, 10.0), "PL": frame("PL", 200, 50.0)}
    metadata = {"model_version": "test", "validation": {"mae_eur": 78.753}}
    save(train(data), metadata, directory, fit_interval(data))
    return directory


def client_with_model(monkeypatch, directory):
    monkeypatch.setenv(MODEL_ENV, str(directory))
    return TestClient(app)


def analyze(client, apartment):
    response = client.post("/analyze", json={"apartment": apartment})
    assert response.status_code == 200
    return response.json()


def test_analyze_returns_estimated_rent_in_cents(monkeypatch, fake_artifact):
    with client_with_model(monkeypatch, fake_artifact) as client:
        body = analyze(client, MARIBOR_APARTMENT)

    # every training row sits on its city median, so the estimate is the
    # Maribor median per m2 x size, give or take
    median_rent_cents = 1128 * 45
    assert isinstance(body["estimatedRentCents"], int)
    assert (
        0.8 * median_rent_cents < body["estimatedRentCents"] < 1.2 * median_rent_cents
    )
    assert body["estimateUnavailableReason"] is None
    assert body["modelVersion"] == "test"
    assert body["rentDifferenceCents"] == 55000 - body["estimatedRentCents"]


def test_outside_coverage_never_gets_a_number(monkeypatch, fake_artifact):
    with client_with_model(monkeypatch, fake_artifact) as client:
        body = analyze(client, {**MARIBOR_APARTMENT, **CELJE})

    assert body["estimatedRentCents"] is None
    assert body["estimateUnavailableReason"] == "outside_coverage"
    assert body["rentDifferenceCents"] is None


def test_missing_artifact_means_model_unavailable(monkeypatch, tmp_path):
    with client_with_model(monkeypatch, tmp_path) as client:
        body = analyze(client, MARIBOR_APARTMENT)
        model = client.get("/model")

    assert body["estimatedRentCents"] is None
    assert body["estimateUnavailableReason"] == "model_unavailable"
    assert body["modelVersion"] is None
    assert model.status_code == 503


def test_model_returns_metadata_and_feature_importance(monkeypatch, fake_artifact):
    with client_with_model(monkeypatch, fake_artifact) as client:
        response = client.get("/model")

    assert response.status_code == 200
    body = response.json()
    assert body["version"] == "test"
    assert body["validationMaeCents"] == 7875
    importance = body["featureImportance"]
    assert {x["feature"] for x in importance} == set(POOLED_FEATURES) - {"country"}
    assert all(x["importance"] >= 0 for x in importance)


@pytest.mark.parametrize(
    ("latitude", "longitude", "city"),
    [
        (46.5598, 15.6385, "Maribor"),
        (46.0569, 14.5058, "Ljubljana"),
        (46.2309, 15.2604, None),  # Celje
        (45.8150, 15.9819, None),  # Zagreb
    ],
)
def test_covered_city(latitude, longitude, city):
    assert covered_city(latitude, longitude) == city


def test_explanation_adds_up_to_the_estimate(monkeypatch, fake_artifact):
    with client_with_model(monkeypatch, fake_artifact) as client:
        body = analyze(client, MARIBOR_APARTMENT)

    explanation = body["explanation"]
    contributions = explanation["contributions"]
    assert (
        explanation["baseRentCents"]
        + sum(x["contributionCents"] for x in contributions)
        == body["estimatedRentCents"]
    )
    assert len(contributions) == 6  # one per group
    sizes = [abs(x["contributionCents"]) for x in contributions]
    assert sizes == sorted(sizes, reverse=True)


def test_no_explanation_without_an_estimate(monkeypatch, fake_artifact, tmp_path):
    with client_with_model(monkeypatch, fake_artifact) as client:
        outside = analyze(client, {**MARIBOR_APARTMENT, **CELJE})
    with client_with_model(monkeypatch, tmp_path) as client:
        unavailable = analyze(client, MARIBOR_APARTMENT)

    assert outside["explanation"] is None
    assert unavailable["explanation"] is None


def test_likely_range_surrounds_the_estimate(monkeypatch, artifact_with_range):
    with client_with_model(monkeypatch, artifact_with_range) as client:
        body = analyze(client, MARIBOR_APARTMENT)

    rent_range = body["estimatedRentRange"]
    assert isinstance(rent_range["lowCents"], int)
    assert (
        rent_range["lowCents"] <= body["estimatedRentCents"] <= rent_range["highCents"]
    )


def test_no_likely_range_without_an_estimate(monkeypatch, artifact_with_range):
    with client_with_model(monkeypatch, artifact_with_range) as client:
        body = analyze(client, {**MARIBOR_APARTMENT, **CELJE})

    assert body["estimatedRentRange"] is None


def test_artifact_from_before_the_range_still_estimates(monkeypatch, fake_artifact):
    with client_with_model(monkeypatch, fake_artifact) as client:
        body = analyze(client, MARIBOR_APARTMENT)

    assert body["estimatedRentCents"] is not None
    assert body["estimatedRentRange"] is None


def test_artifact_with_other_quantiles_has_no_range(monkeypatch, tmp_path):
    data = {"DE": frame("DE", 200, 10.0), "PL": frame("PL", 200, 50.0)}
    interval = dict(zip((0.05, 0.95), fit_interval(data).values()))
    metadata = {"model_version": "test", "validation": {"mae_eur": 78.753}}
    save(train(data), metadata, tmp_path, interval)
    with client_with_model(monkeypatch, tmp_path) as client:
        body = analyze(client, MARIBOR_APARTMENT)

    assert body["estimatedRentCents"] is not None
    assert body["estimatedRentRange"] is None
