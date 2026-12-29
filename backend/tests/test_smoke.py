"""Issue #27: the smoke script's checks, against the app with mocked providers."""

import httpx
import pytest
from fastapi.testclient import TestClient

from backend import location, pictures, smoke
from backend.inference import MODEL_ENV
from backend.main import app
from backend.tests.test_inference import artifact_with_range  # noqa: F401 (fixture)
from backend.tests.test_location import Providers, ors_key  # noqa: F401 (autouse)
from ml.evaluate import load_listings

FERI_FEATURE = {
    "type": "Feature",
    "properties": {"street": "Koroška cesta", "housenumber": "46", "city": "Maribor"},
    "geometry": {"type": "Point", "coordinates": [15.623446, 46.562063]},
}


@pytest.fixture
def client(monkeypatch, artifact_with_range):  # noqa: F811
    monkeypatch.setenv(MODEL_ENV, str(artifact_with_range))
    monkeypatch.setattr(smoke, "deployed_model_version", lambda: "test")

    async def tesseract(_):  # what Tesseract reads in smoke_listing_picture.jpg
        return "Oddam 2-sobno stanovanje\nCena: 650,00 €/mesec\nVelikost: 45,5 m2"

    monkeypatch.setattr(pictures, "tesseract", tesseract)
    mocked = httpx.Client(transport=httpx.MockTransport(Providers()))
    monkeypatch.setattr(location, "client", lambda: mocked)
    with TestClient(app) as client:
        app.state.geocode_client = httpx.Client(
            transport=httpx.MockTransport(
                lambda r: httpx.Response(200, json={"features": [FERI_FEATURE]})
            )
        )
        yield client


def test_every_check_passes_on_a_healthy_backend(client, capsys):
    assert smoke.run(client)
    assert "FAIL" not in capsys.readouterr().out


def test_a_model_version_other_than_render_yaml_fails(client, monkeypatch, capsys):
    monkeypatch.setattr(smoke, "deployed_model_version", lambda: "pooled-2099-01-01")

    assert not smoke.run(client)
    assert "FAIL  model: serves test" in capsys.readouterr().out


def test_unavailable_travel_times_fail(client, monkeypatch, capsys):
    monkeypatch.delenv(location.ORS_KEY_ENV)

    assert not smoke.run(client)
    assert "travel times provider_unavailable" in capsys.readouterr().out


def test_a_misread_listing_picture_fails(client, monkeypatch, capsys):
    async def tesseract(_):
        return "Cena: 560,00 €/mesec\nVelikost: 45,5 m2\n2-sobno"

    monkeypatch.setattr(pictures, "tesseract", tesseract)

    assert not smoke.run(client)
    assert (
        "FAIL  listing picture: read rent, size and rooms (56000"
        in capsys.readouterr().out
    )


def test_listing_becomes_contract_apartment():
    listing = load_listings()[0]  # Maribor, 65.3 m2, 3 rooms, no balcony, no lift
    body = smoke.apartment(listing)

    assert body["sizeM2"] == 65.3
    assert body["askingRentCents"] == 67000
    assert body["amenities"] == {"balcony": False, "lift": False}


def test_render_yaml_names_a_model_version():
    assert smoke.deployed_model_version().startswith("pooled-")
