"""Issue #91: reading a listing picture. All listing texts here are made up."""

import asyncio
import io
import logging
import os
import shutil
import tempfile
import threading

import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont

from backend import main, pictures
from backend.schemas import MAX_PICTURE_BYTES

LISTING = """Oddamo 2,5-sobno stanovanje, 65,3 m2
Koroška cesta 146, Maribor
Najemnina: 1.250,00 EUR/mesec
Stroški niso vključeni. Varščina 2.500 €.
Nadstropje: 3/5, leto izgradnje 1980, adaptirano l. 2023
Stanovanje je opremljeno, ima balkon in nima dvigala."""


def read(text):
    values = pictures.values(text, current_year=2026)
    return values.model_dump(exclude_defaults=True) if values else {}


def test_a_whole_listing():
    assert read(LISTING) == {
        "address_text": "Koroška cesta 146, Maribor",
        "asking_rent_cents": 125000,
        "utilities_included": False,
        "size_m2": 65.3,
        "rooms": 2.5,
        "floor": 3,
        "building_floors": 5,
        "year_built": 1980,
        "amenities": {"furnished": True, "balcony": True, "lift": False},
    }


def test_nothing_found():
    assert pictures.values("Lepo stanovanje, 3 minute do postaje") is None


@pytest.mark.parametrize(
    ("text", "eur"),
    [
        ("650 €/mesec", 650),
        ("Cena: 1 250 EUR", 1250),
        ("€ 700 per month", 700),
        ("Rent: 1,100 EUR", 1100),
        ("Najemnina\n650,- €", 650),
        ("Cena: 650 € + stroški", 650),
        ("Brez provizije! 650 €", 650),
        ("Oddam, 650 €, varščina 1.300 €, stroški 120 €", 650),
        ("650 € + 120 € stroškov", 650),
        ("Najemnina 650 €, agencijska provizija 300 €", 650),
        ("Rent: 800 EUR. Deposit: 1600 EUR", 800),
        ("Stroški cca 150 €\nCena 600 €", 600),
        ("Cena: 700 €\nDrugo: 900 €", 700),
        # Nothing to take.
        ("12,50 €/m2", None),
        ("Cena na m2: 120 €", None),
        ("Varščina: 650 €", None),
        ("Varščina:\n1.300 €", None),
        ("Kavcija v višini dveh najemnin 1.300 €", None),
        ("1.300 € varščine", None),
        ("Stroški 120 €", None),
        ("Ara: 500 €", None),
        ("Parkirno mesto 100 €", None),
        ("Prodajna cena: 150.000 €", None),
        ("Pokličite 041 650 700", None),
        ("600 € ali 700 €", None),
        ("Cena 600-700 €", None),
        ("soba 2 650 €", None),
        ("Cena: 650,50 €", None),
        ("Cena: 12.000 €", None),
    ],
)
def test_rent(text, eur):
    assert read(text).get("asking_rent_cents") == (eur and eur * 100)


@pytest.mark.parametrize(
    ("text", "m2"),
    [
        ("65,3 m2", 65.3),
        ("Velikost: 48 m²", 48),
        ("Površina\n52.5 m 2", 52.5),
        ("Velikost 40 m?", 40),
        ("2-sobno, 55 m2, balkon 9 m2, klet 8 m2", 55),
        ("65 m2 + 12 m2 terase", 65),
        ("Stanovanje 65 m2\nVelikost: 65,30 m2", 65.3),
        ("Do trgovine 300 m?", None),
        ("Atrij: 20 m2", None),
        ("Parcela 400 m2", None),
        ("12 €/m2", None),
        ("Velikost 45 m2\nVelikost 60 m2", None),
        ("Velikost 900 m2", None),
    ],
)
def test_size(text, m2):
    assert read(text).get("size_m2") == m2


@pytest.mark.parametrize(
    ("text", "rooms"),
    [
        ("2-sobno stanovanje", 2),
        ("1,5-sobno", 1.5),
        ("Garsonjera", 1),
        ("dvosobno", 2),
        ("Dvoinpolsobno", 2.5),
        ("3 rooms", 3),
        ("Studio apartment", 1),
        ("Studio Nepremičnine", None),
        ("dvosobno ali trisobno", None),
        ("12-sobna vila", None),
    ],
)
def test_rooms(text, rooms):
    assert read(text).get("rooms") == rooms


@pytest.mark.parametrize(
    ("text", "floor", "building"),
    [
        ("Nadstropje: 3/5", 3, 5),
        ("nadstropje: 3 od 5", 3, 5),
        ("3/5 nadstropje", 3, 5),
        ("2. nadstropje", 2, None),
        ("Floor 2 of 4", 2, 4),
        ("pritličje", 0, None),
        ("P/4", 0, 4),
        ("4-nadstropna stavba", None, 4),
        ("Stavba ima 6 nadstropij", None, 6),
        ("Objavljeno 3/5/2026", None, None),
        ("Nadstropje 3/5/2026", None, None),
        ("Slika 3/5", None, None),
        ("3/4 stanovanja", None, None),
        ("Nadstropje: 6/4", None, None),
        ("Shramba v pritličju", None, None),
        ("2. nadstropje\nnadstropje: 3", None, None),
    ],
)
def test_floors(text, floor, building):
    values = read(text)
    assert (values.get("floor"), values.get("building_floors")) == (floor, building)


@pytest.mark.parametrize(
    ("text", "year"),
    [
        ("l. 1980", 1980),
        ("Leto izgradnje: 1980", 1980),
        ("Zgrajeno leta 1975, prenovljeno 2020", 1975),
        ("Built in 2005", 2005),
        ("adaptirano l. 2023", None),
        ("Prenovljeno leta 2022", None),
        ("Objavljeno: 3. 5. 2026", None),
        ("Vseljivo l. 2026", None),
        ("zgrajeno 1750", None),
        ("zgrajeno 2030", None),
    ],
)
def test_year_built(text, year):
    assert read(text).get("year_built") == year


@pytest.mark.parametrize(
    ("text", "included"),
    [
        ("Stroški niso vključeni", False),
        ("520 € + stroski", False),
        ("650 € + stroški", False),
        ("Stroški vključeni", True),
        ("vključno s stroški", True),
        ("Utilities not included", False),
        ("Utilities included", True),
        ("Stroški 120 €", None),
        ("Stroški vključeni razen elektrike", None),
    ],
)
def test_utilities(text, included):
    assert read(text).get("utilities_included") is included


@pytest.mark.parametrize(
    ("text", "amenities"),
    [
        ("z balkonom in dvigalom", {"balcony": True, "lift": True}),
        ("brez balkona, ni dvigala", {"balcony": False, "lift": False}),
        ("Neopremljeno. Garaža.", {"furnished": False, "parking": True}),
        ("Opremljen, parkirno mesto", {"furnished": True, "parking": True}),
        ("Loža, lift: ne", {"balcony": True, "lift": False}),
        ("Dvigalo in balkon: ne", {"lift": False, "balcony": False}),
        ("delno opremljeno", {}),
        ("Opremljena kuhinja", {}),
        ("Parkirišče v bližini", {}),
        ("Možnost najema garaže", {}),
        ("Ima balkon. Brez balkona.", {}),
        ("Balkonska vrata", {"balcony": True}),
    ],
)
def test_amenities(text, amenities):
    assert read(text).get("amenities", {}) == amenities


@pytest.mark.parametrize(
    ("text", "address"),
    [
        ("Koroška cesta 46, Maribor", "Koroška cesta 46, Maribor"),
        ("Ulica heroja Bračiča 5", "Ulica heroja Bračiča 5"),
        ("@ Naslov: Trg svobode 3a", "Trg svobode 3a"),
        ("Koroška cesta, Maribor", None),
        ("Stanovanje na Koroški cesti 46", None),
        ("Kontakt:\nSlovenska ulica 2, Maribor", None),
        ("Agencija Primer d.o.o., Slovenska ulica 2", None),
        ("Slovenska ulica 2\nGosposka ulica 4", None),
    ],
)
def test_address(text, address):
    assert read(text).get("address_text") == address


# --- The endpoint ------------------------------------------------------------


def picture(kind="PNG", size=(60, 40)):
    out = io.BytesIO()
    Image.new("L", size, 255).save(out, kind)
    return out.getvalue()


def post(client, content=None, content_type="image/png"):
    return client.post(
        "/listing-picture",
        content=picture() if content is None else content,
        headers={"Content-Type": content_type},
    )


def detail(response):
    return response.status_code, response.json()["detail"]


@pytest.fixture
def client():
    with TestClient(main.app) as client:
        yield client


@pytest.fixture
def text(monkeypatch):
    """Tesseract answering the text in the returned list; counts its runs."""
    answer = [LISTING]

    async def tesseract(_):
        answer.append("run")
        return answer[0]

    monkeypatch.setattr(pictures, "tesseract", tesseract)
    return answer


def test_answers_the_values(client, text):
    response = post(client)

    assert response.status_code == 200
    assert response.json()["askingRentCents"] == 125000
    assert response.json()["addressText"] == "Koroška cesta 146, Maribor"
    assert post(client, picture("JPEG"), "image/jpeg").status_code == 200


def test_nothing_read(client, text):
    text[0] = "Lepo stanovanje"

    assert detail(post(client)) == (422, "nothing_read")


@pytest.mark.parametrize(
    ("content", "content_type"),
    [
        (picture(), "application/pdf"),
        (picture(), "image/jpeg"),
        (picture("GIF"), "image/png"),
        (b"not a picture", "image/png"),
        (b"", "image/png"),
        (picture()[:40], "image/png"),
    ],
)
def test_not_a_picture_never_reaches_tesseract(client, text, content, content_type):
    assert detail(post(client, content, content_type)) == (415, "picture_not_accepted")
    assert "run" not in text


@pytest.mark.parametrize("size", [(2500, 2500), (20000, 10000)])
def test_too_many_pixels(client, text, size):
    assert detail(post(client, picture(size=size))) == (413, "picture_too_large")
    assert "run" not in text


def test_too_many_bytes_declared_or_not(client, text):
    big = bytes(MAX_PICTURE_BYTES + 1)
    chunked = (big[i : i + 65536] for i in range(0, len(big), 65536))

    assert detail(post(client, big)) == (413, "picture_too_large")
    assert detail(post(client, chunked)) == (413, "picture_too_large")
    assert "run" not in text


def test_rate_limit(client, text):
    statuses = [post(client).status_code for _ in range(main.PICTURE_PER_MINUTE)]
    refused = post(client)

    assert statuses == [200] * main.PICTURE_PER_MINUTE
    assert detail(refused) == (429, "rate_limited")
    assert "Retry-After" in refused.headers


def test_one_at_a_time_while_others_keep_answering(client, monkeypatch):
    started, release = threading.Event(), threading.Event()

    async def slow(_):
        started.set()
        await asyncio.to_thread(release.wait, 5)
        return LISTING

    monkeypatch.setattr(pictures, "tesseract", slow)
    first = []
    thread = threading.Thread(target=lambda: first.append(post(client)))
    thread.start()
    assert started.wait(5)

    assert detail(post(client)) == (503, "reader_busy")
    assert client.get("/health").status_code == 200
    release.set()
    thread.join()
    assert first[0].status_code == 200
    assert post(client).status_code == 200


def fake_tesseract(monkeypatch, tmp_path, script):
    path = tmp_path / "tesseract"
    path.write_text(f"#!/bin/sh\n{script}\n")
    path.chmod(0o755)
    monkeypatch.setenv("PATH", f"{tmp_path}{os.pathsep}{os.environ['PATH']}")


posix = pytest.mark.skipif(os.name != "posix", reason="the fake is a shell script")


@posix
@pytest.mark.parametrize("script", ["exit 1", "exec sleep 20"])
def test_failure_or_time_out_frees_the_reader(client, monkeypatch, tmp_path, script):
    monkeypatch.setattr(pictures, "TIMEOUT_SECONDS", 0.2)
    fake_tesseract(monkeypatch, tmp_path, script)

    assert detail(post(client)) == (503, "reader_failed")
    assert not main.app.state.reader.locked()
    fake_tesseract(monkeypatch, tmp_path, "cat >/dev/null; echo '650 EUR'")
    assert post(client).json()["askingRentCents"] == 65000


@posix
def test_one_thread(monkeypatch, tmp_path):
    fake_tesseract(monkeypatch, tmp_path, 'cat >/dev/null; echo "$OMP_THREAD_LIMIT $*"')

    assert asyncio.run(pictures.tesseract(b"x")) == "1 stdin stdout -l slv+eng\n"


@posix
def test_a_cancelled_reading_kills_tesseract(monkeypatch, tmp_path):
    pid = tmp_path / "pid"
    fake_tesseract(monkeypatch, tmp_path, f"echo $$ > {pid}; exec sleep 20")

    async def cancel():
        task = asyncio.create_task(pictures.tesseract(b"x"))
        while not (pid.exists() and pid.read_text().endswith("\n")):
            await asyncio.sleep(0.01)
        task.cancel()
        with pytest.raises(asyncio.CancelledError):
            await task

    asyncio.run(cancel())
    with pytest.raises(ProcessLookupError):
        os.kill(int(pid.read_text()), 0)


def test_missing_tesseract(client, monkeypatch, tmp_path):
    monkeypatch.setenv("PATH", str(tmp_path))

    assert detail(post(client)) == (503, "reader_failed")


def test_nothing_is_logged_or_left_in_temp_files(
    client, monkeypatch, tmp_path, caplog, capfd
):
    monkeypatch.setattr(tempfile, "tempdir", str(tmp_path))
    monkeypatch.setenv("TMPDIR", str(tmp_path))
    caplog.set_level(logging.DEBUG)

    async def broken(_):
        raise ValueError("Koroška cesta 146")

    monkeypatch.setattr(pictures, "tesseract", broken)
    response = post(client)

    assert detail(response) == (503, "reader_failed")
    assert "Koroška" not in caplog.text + "".join(capfd.readouterr())
    assert list(tmp_path.iterdir()) == []


@pytest.mark.skipif(shutil.which("tesseract") is None, reason="needs Tesseract")
def test_real_tesseract_reads_a_drawn_listing(client):
    image = Image.new("RGB", (1000, 360), "white")
    ImageDraw.Draw(image).multiline_text(
        (40, 30),
        "2-sobno stanovanje\nVelikost: 54 m2\nNajemnina: 650 EUR/mesec\nLeto izgradnje 1980",
        fill="black",
        font=ImageFont.load_default(size=40),
        spacing=30,
    )
    out = io.BytesIO()
    image.save(out, "PNG")

    body = post(client, out.getvalue()).json()

    assert (body["askingRentCents"], body["sizeM2"], body["rooms"]) == (65000, 54, 2)
    assert body["yearBuilt"] == 1980


def test_common_phrasings_and_a_price_per_person():
    read = pictures.values(
        "3/5 nad.\nV ceno niso vključeni stroški\nCena na osebo 250 €"
    )
    assert (read.floor, read.building_floors) == (3, 5)
    assert read.utilities_included is False
    assert read.asking_rent_cents is None
