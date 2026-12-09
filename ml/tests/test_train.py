from ml.evaluate import load_listings
from ml.tests.test_combined import frame
from ml.train import estimate_rent_eur, load, save, train


def test_saved_artifact_loads_and_predicts_a_plausible_rent(tmp_path):
    model = train({"DE": frame("DE", 200, 10.0), "PL": frame("PL", 200, 50.0)})
    save(model, {"model_version": "test"}, tmp_path)

    loaded, metadata = load(tmp_path)
    listing = load_listings()[0]
    rent = estimate_rent_eur(loaded, [listing])[0]

    # every training row sits on its city median, so the estimate is the
    # city median per m2 x size, give or take
    assert metadata["model_version"] == "test"
    median_rent = 11.28 * float(listing["size_m2"])
    assert 0.8 * median_rent < rent < 1.2 * median_rent
