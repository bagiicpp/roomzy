import pytest

from ml.evaluate import COLUMNS, baseline_rent_eur, load_listings, score


def listing(city, rent_eur, size_m2):
    row = dict.fromkeys(COLUMNS, "")
    row.update(city=city, asking_rent_cents=str(rent_eur * 100), size_m2=str(size_m2))
    return row


def test_baseline_is_city_median_times_size():
    assert baseline_rent_eur("Maribor", 50) == pytest.approx(564.0)


def test_score_per_city():
    listings = [
        listing("Maribor", 500, 50),
        listing("Maribor", 600, 50),
        listing("Ljubljana", 900, 50),
    ]
    results = score(listings, [550, 550, 900])

    assert results["Maribor"]["n"] == 2
    assert results["Maribor"]["mae_eur"] == pytest.approx(50)
    assert results["Maribor"]["mape"] == pytest.approx((50 / 500 + 50 / 600) / 2)
    assert results["Maribor"]["baseline_mae_eur"] == pytest.approx((64 + 36) / 2)
    assert results["Ljubljana"]["mae_eur"] == 0


def test_score_needs_one_estimate_per_listing():
    with pytest.raises(ValueError):
        score([listing("Maribor", 500, 50)], [])


def test_load_listings_rejects_wrong_columns(tmp_path):
    path = tmp_path / "listings.csv"
    path.write_text("city,price\nMaribor,500\n", encoding="utf-8")
    with pytest.raises(ValueError):
        load_listings(path)


def test_committed_csv_has_the_fixed_columns():
    load_listings()
