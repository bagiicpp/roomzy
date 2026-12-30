"""Issues #89 and #93: scoring the deployed backend's reading of listing pictures."""

import io

import httpx
import pytest
from PIL import Image

from backend import picture_quality
from backend.picture_quality import FIELDS, outcome, read_picture, report, score, shrink

READ = {
    "addressText": "Koroška cesta 46, Maribor",
    "askingRentCents": 65000,
    "utilitiesIncluded": False,
    "sizeM2": 45.5,
    "rooms": 2,
    "floor": 3,
    "amenities": {"balcony": True},
}


@pytest.mark.parametrize(
    ("field", "expected", "result"),
    [
        ("address", "Koroška cesta 46", "right"),
        ("address", "Koroska cesta 64", "wrong"),
        ("asking_rent_eur", "650", "right"),
        ("asking_rent_eur", "600", "wrong"),
        ("utilities_included", "no", "right"),
        ("size_m2", "45", "right"),
        ("size_m2", "44.9", "wrong"),
        ("rooms", "2", "right"),
        ("floor", "3", "right"),
        ("building_floors", "5", "empty"),
        ("building_floors", "", "right"),
        ("year_built", "", "right"),
        ("balcony", "yes", "right"),
        ("lift", "no", "empty"),
        ("lift", "", "right"),
    ],
)
def test_outcome(field, expected, result):
    assert outcome(field, expected, READ) == result


@pytest.mark.parametrize(
    ("expected", "read", "result"),
    [
        ("Koroška cesta 4", "Koroška cesta 46, Maribor", "wrong"),
        ("Koroška cesta 42", "Koroška cesta 4, 2000 Maribor", "wrong"),
        ("Koroška cesta 4", "Koroška cesta 4a, Maribor", "wrong"),
        ("Koroška cesta 4a", "KOROSKA CESTA 4 A, Maribor", "right"),
        ("Koroška cesta 4", "Koroška cesta 4, 2000 Maribor", "right"),
    ],
)
def test_the_whole_house_number_must_match(expected, read, result):
    assert outcome("address", expected, {"addressText": read}) == result


@pytest.mark.parametrize(
    "bad", [{"size_m2": "45,5"}, {"file": "missing.png"}, {"kind": "scan"}]
)
def test_a_bad_row_is_refused_before_any_picture_is_sent(tmp_path, bad):
    Image.new("RGB", (100, 100)).save(tmp_path / "a.png")
    row = {f: "" for f in FIELDS} | {"file": "a.png", "kind": "photo"}
    sent = []

    with pytest.raises(ValueError, match="picture 2"):
        score([row, row | bad], sent.append, tmp_path)

    assert sent == []


def test_a_time_out_is_counted_and_the_run_goes_on(tmp_path):
    Image.new("RGB", (100, 100)).save(tmp_path / "a.png")
    row = {f: "" for f in FIELDS} | {"file": "a.png", "kind": "photo"}
    calls = []

    def answer(request):
        calls.append(request)
        if len(calls) == 1:
            raise httpx.ReadTimeout("slow")
        return httpx.Response(200, json=READ)

    transport = httpx.MockTransport(answer)
    with httpx.Client(transport=transport, base_url="http://test") as http:
        results = score([row, row], lambda p: read_picture(http, p), tmp_path)

    assert "photo: 2 pictures (1 x no answer, 1 x 200)" in report(results)


def test_a_value_the_listing_doesnt_show_is_wrong():
    assert outcome("floor", "", READ) == "wrong"
    assert outcome("balcony", "", READ) == "wrong"


def test_yes_no_columns_reject_other_text():
    with pytest.raises(ValueError):
        outcome("lift", "maybe", READ)


def test_shrinks_like_the_app():
    picture = io.BytesIO()
    Image.new("RGB", (3000, 2000), "white").save(picture, "PNG")
    shrunk = Image.open(io.BytesIO(shrink(picture.getvalue())))
    assert (shrunk.format, shrunk.size) == ("JPEG", (1600, 1067))


def test_shrink_turns_phone_photos_upright():
    exif = Image.Exif()
    exif[0x0112] = 6  # stored sideways
    sideways = io.BytesIO()
    Image.new("RGB", (400, 300)).save(sideways, "JPEG", exif=exif)
    assert Image.open(io.BytesIO(shrink(sideways.getvalue()))).size == (300, 400)


def test_report_has_totals_only(tmp_path):
    picture = io.BytesIO()
    Image.new("RGB", (100, 100), "white").save(picture, "PNG")
    (tmp_path / "secret-listing.png").write_bytes(picture.getvalue())
    row = {f: "" for f in FIELDS} | {"file": "secret-listing.png", "kind": "photo"}
    answers = [row | {"asking_rent_eur": "650", "address": "Koroška cesta 46"}]

    results = score(answers, lambda picture: (200, READ, 2.0), tmp_path)
    text = report(results)

    assert "| photo | asking_rent_eur | 1 | 0 | 0 |" in text
    assert "| photo | floor | 0 | 1 | 0 |" in text  # read, but not in the listing
    assert "photo: 1 pictures (1 x 200), seconds median 2.0, max 2.0" in text
    for secret in ("secret-listing", "Koroška", "650"):
        assert secret not in text


def test_nothing_read_counts_every_field_empty(tmp_path):
    picture = io.BytesIO()
    Image.new("RGB", (100, 100), "white").save(picture, "PNG")
    (tmp_path / "a.png").write_bytes(picture.getvalue())
    row = {f: "" for f in FIELDS} | {
        "file": "a.png",
        "kind": "screenshot",
        "rooms": "2",
    }

    [result] = score([row], lambda picture: (422, {}, 1.0), tmp_path)

    assert result["outcomes"]["rooms"] == "empty"
    assert result["outcomes"]["floor"] == "right"


def test_usage_without_arguments(capsys):
    assert picture_quality.main(["picture_quality"]) == 2
    assert "answers.csv" in capsys.readouterr().out
