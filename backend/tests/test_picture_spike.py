"""Issue #89: the picture spike's reading and scoring, without Tesseract."""

import pytest
from fastapi.testclient import TestClient

from backend import picture_spike
from backend.picture_spike import form_values, number, outcome, report

LISTING = """Oddam 2,5-sobno stanovanje
Koroška cesta 46, Maribor
Cena: 1.200,00 €/mesec
Velikost: 45,5 m2
Nadstropje 2/4, zgrajeno 1975"""


@pytest.mark.parametrize(
    ("text", "value"),
    [("1.200", 1200), ("1 200,50", 1200.5), ("45,5", 45.5), ("45.5", 45.5)],
)
def test_numbers_in_slovenian_and_english_format(text, value):
    assert number(text) == value


def test_form_values_from_a_listing():
    assert form_values(LISTING) == {
        "asking_rent_eur": 1200,
        "size_m2": 45.5,
        "rooms": 2.5,
    }


def test_nothing_is_guessed():
    assert form_values("Lepo stanovanje v centru, 3 minute do postaje") == {
        "asking_rent_eur": None,
        "size_m2": None,
        "rooms": None,
    }


def test_implausible_amounts_are_left_empty():
    # A deposit of 20 EUR or a 2 m2 storage room isn't the rent or the size.
    assert form_values("Varščina 20 € | shramba 2 m2")["asking_rent_eur"] is None
    assert form_values("Varščina 20 € | shramba 2 m2")["size_m2"] is None


def test_numbers_never_join_across_lines():
    # A house number at a line's end and the rent on the next line.
    assert form_values("Koroška cesta 46\n650 €")["asking_rent_eur"] == 650


def test_non_breaking_space_in_thousands():
    assert form_values("1\u00a0200 €")["asking_rent_eur"] == 1200


def test_room_words():
    assert form_values("Garsonjera v centru")["rooms"] == 1
    assert form_values("EUR 550, 2 rooms")["rooms"] == 2


@pytest.mark.parametrize(
    ("expected", "read", "result"),
    [("650", 650.0, "right"), ("650", 600.0, "wrong"), ("650", None, "empty"),
     ("", None, "right"), ("", 650.0, "wrong")],
)  # fmt: skip
def test_outcome(expected, read, result):
    assert outcome(expected, read, "asking_rent_eur") == result


def test_size_within_half_a_square_metre():
    assert outcome("45.5", 45.0, "size_m2") == "right"
    assert outcome("45.5", 44.9, "size_m2") == "wrong"


def test_read_answers_values_but_never_the_text(monkeypatch):
    monkeypatch.setattr(picture_spike, "tesseract", lambda picture: (LISTING, 61.0))
    client = TestClient(picture_spike.app)
    response = client.post(
        "/read", content=b"picture", params={"address": "Koroška cesta 46"}
    )
    assert response.status_code == 200
    body = response.json()
    assert body["values"] == {"asking_rent_eur": 1200, "size_m2": 45.5, "rooms": 2.5}
    assert body["address_found"] is True
    assert body["tesseract_peak_mb"] == 61.0
    assert "Koroška" not in response.text


def test_read_needs_a_picture():
    assert TestClient(picture_spike.app).post("/read").status_code == 400


def test_report_has_totals_only():
    result = {
        "kind": "photo", "max_side": 1600, "seconds": 2.0, "tesseract_peak_mb": 80.0,
        "kilobytes": 300.0,
        "outcomes": {"asking_rent_eur": "right", "size_m2": "wrong", "rooms": "empty",
                     "address": "right"},
    }  # fmt: skip
    text = report([result])
    assert "| photo | 1 | size_m2 | 0 | 1 | 0 |" in text
    assert "max 80 MB" in text
