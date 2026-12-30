"""Issues #89 and #93: how well the deployed backend reads real listing pictures.

Sends each test picture to `POST /listing-picture`, shrunk as the app does, and
prints totals only, as Markdown for the issues: per field and per kind of
picture, how often the value was right, wrong or left empty, and the seconds
per picture. The test pictures show other people's listings, so they are never
committed, and this never prints file names, text or values. Run:

    uv run python -m backend.picture_quality <pictures-folder> <answers.csv> [base-url]

The base URL defaults to the Render deployment. answers.csv has one row per
picture. A value left empty means the listing doesn't show it, so a value read
anyway counts as wrong. Yes/no columns take yes, no or empty:

    file,kind,address,asking_rent_eur,utilities_included,size_m2,rooms,floor,building_floors,year_built,balcony,lift,furnished,parking
    a.png,screenshot,Koroška cesta 46,650,no,45.5,2,3,5,1980,yes,no,,
    b.jpg,photo,,520,,,1.5,,,,,,yes,
"""

import csv
import io
import re
import statistics
import sys
import time
import unicodedata
from collections.abc import Callable
from pathlib import Path

import httpx
from PIL import Image, ImageOps

from backend.smoke import DEPLOYED_URL, WAKE_TIMEOUT_SECONDS

KINDS = ["screenshot", "photo"]
# As the app sends it (mobile/src/components/picture-fill.tsx).
LONGEST_SIDE, JPEG_QUALITY = 1600, 80
SECONDS_BETWEEN = 11  # the API reads at most 6 pictures a minute per client
TIMEOUT_SECONDS = 60
AMENITIES = ["balcony", "lift", "furnished", "parking"]
OUTCOMES = ("right", "wrong", "empty")


def plain(text: str) -> str:
    """Lowercase words without accents, spaces around each, so only whole words match."""
    text = (
        unicodedata.normalize("NFKD", text.lower()).encode("ascii", "ignore").decode()
    )
    text = re.sub(r"(\d) ([a-z])\b", r"\1\2", text)  # "46 a" is house number 46a
    return f" {' '.join(re.findall('[a-z0-9]+', text))} "


def yes_no(text: str) -> bool:
    if text not in ("yes", "no"):
        raise ValueError(f"expected yes, no or empty, not {text!r}")
    return text == "yes"


def equal(expected, read) -> bool:
    return expected == read


# Field: (answers.csv column -> expected value, response -> read value, same?)
FIELDS: dict[str, tuple[Callable, Callable, Callable]] = {
    "address": (
        str,
        lambda r: r.get("addressText"),
        # Right when the street and number are in the read text, which may add a city.
        lambda expected, read: plain(expected) in plain(read),
    ),
    "asking_rent_eur": (
        float,
        lambda r: r["askingRentCents"] / 100 if r.get("askingRentCents") else None,
        lambda expected, read: abs(expected - read) < 0.5,
    ),
    "utilities_included": (yes_no, lambda r: r.get("utilitiesIncluded"), equal),
    "size_m2": (
        float,
        lambda r: r.get("sizeM2"),
        lambda expected, read: abs(expected - read) <= 0.5,
    ),
    "rooms": (float, lambda r: r.get("rooms"), equal),
    "floor": (int, lambda r: r.get("floor"), equal),
    "building_floors": (int, lambda r: r.get("buildingFloors"), equal),
    "year_built": (int, lambda r: r.get("yearBuilt"), equal),
    **{
        code: (yes_no, lambda r, code=code: r.get("amenities", {}).get(code), equal)
        for code in AMENITIES
    },
}


def outcome(field: str, expected_text: str, response: dict) -> str:
    """right, wrong or empty. With no expected value, only an empty answer is right."""
    parse, get, same = FIELDS[field]
    read = get(response)
    if not expected_text:
        return "right" if read is None else "wrong"
    expected = parse(expected_text)  # also checks answers.csv when nothing was read
    if read is None:
        return "empty"
    return "right" if same(expected, read) else "wrong"


def shrink(picture: bytes) -> bytes:
    """The picture as the app sends it: an upright JPEG, longest side at most 1600 px."""
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(picture))).convert("RGB")
    image.thumbnail((LONGEST_SIDE, LONGEST_SIDE))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=JPEG_QUALITY)
    return out.getvalue()


def read_picture(http: httpx.Client, picture: bytes) -> tuple[int, dict, float]:
    """Status (0 for no answer), response and seconds. Tries once more when the API is busy."""
    for attempt in range(2):
        started = time.perf_counter()
        try:
            response = http.post(
                "/listing-picture",
                content=picture,
                headers={"Content-Type": "image/jpeg"},
            )
        except httpx.TransportError:  # one time-out must not lose the whole run
            return 0, {}, time.perf_counter() - started
        seconds = time.perf_counter() - started
        busy = response.status_code == 429 or (
            response.status_code == 503 and "reader_busy" in response.text
        )
        if not busy or attempt == 1:
            break
        time.sleep(float(response.headers.get("Retry-After", SECONDS_BETWEEN)))
    answer = response.json() if response.status_code == 200 else {}
    return response.status_code, answer, seconds


def prepare(answers: list[dict], folder: Path) -> list[bytes]:
    """The pictures to send. Refuses a bad row now, not minutes into the run."""
    pictures = []
    for i, row in enumerate(answers, 1):
        if missing := {"file", "kind", *FIELDS} - row.keys():
            raise ValueError(f"answers.csv has no column {', '.join(sorted(missing))}")
        if row["kind"] not in KINDS:
            raise ValueError(f"picture {i}: kind must be screenshot or photo")
        for field, (parse, _, _) in FIELDS.items():
            try:
                if row[field]:
                    parse(row[field])
            except ValueError:
                raise ValueError(f"picture {i}: {field} is not valid") from None
        try:
            pictures.append(shrink((folder / row["file"]).read_bytes()))
        except OSError:
            raise ValueError(f"picture {i}: file missing or not a picture") from None
    return pictures


def score(
    answers: list[dict], read: Callable[[bytes], tuple[int, dict, float]], folder: Path
):
    results = []
    pictures = prepare(answers, folder)
    for i, (row, picture) in enumerate(zip(answers, pictures, strict=True)):
        status, response, seconds = read(picture)
        # 422 nothing_read is an answer: every field was left empty.
        answered = status in (200, 422)
        outcomes = {f: outcome(f, row[f], response) for f in FIELDS} if answered else {}
        results.append(
            {
                "kind": row["kind"],
                "status": status,
                "seconds": seconds,
                "outcomes": outcomes,
            }
        )
        print(f"{i + 1} of {len(answers)} pictures", file=sys.stderr)
    return results


def report(results: list[dict]) -> str:
    """Markdown totals: no file names, text or values."""
    lines = [
        f"Pictures sent as JPEG, longest side {LONGEST_SIDE} px. Wrong values matter more than empty ones.",
        "",
        "| Kind | Field | Right | Wrong | Empty |",
        "| --- | --- | --- | --- | --- |",
    ]
    for kind in KINDS:
        answered = [r for r in results if r["kind"] == kind and r["outcomes"]]
        for field in FIELDS:
            counts = [r["outcomes"][field] for r in answered]
            if counts:
                lines.append(
                    f"| {kind} | {field} | "
                    + " | ".join(str(counts.count(o)) for o in OUTCOMES)
                    + " |"
                )
    lines.append("")
    for kind in KINDS:
        of_kind = [r for r in results if r["kind"] == kind]
        if not of_kind:
            continue
        statuses = {
            s: sum(r["status"] == s for r in of_kind)
            for s in sorted({r["status"] for r in of_kind})
        }
        seconds = [r["seconds"] for r in of_kind if r["status"] == 200]
        timing = (
            f", seconds median {statistics.median(seconds):.1f}, max {max(seconds):.1f}"
            if seconds
            else ""
        )
        shown = ", ".join(f"{n} x {s or 'no answer'}" for s, n in statuses.items())
        lines.append(f"- {kind}: {len(of_kind)} pictures ({shown}){timing}")
    lines.append(
        "- Address: right means the street and number were read; it is never chosen as the location."
    )
    return "\n".join(lines)


def main(argv: list[str]) -> int:
    if len(argv) not in (3, 4):
        print(__doc__)
        return 2
    sys.stdout.reconfigure(encoding="utf-8")
    folder, answers_csv = Path(argv[1]), Path(argv[2])
    with answers_csv.open(encoding="utf-8-sig", newline="") as f:
        answers = list(csv.DictReader(f))
    base_url = argv[3] if len(argv) == 4 else DEPLOYED_URL
    with httpx.Client(base_url=base_url, timeout=TIMEOUT_SECONDS) as http:
        http.get("/health", timeout=WAKE_TIMEOUT_SECONDS)  # the free instance sleeps

        def read(picture: bytes):
            answer = read_picture(http, picture)
            time.sleep(SECONDS_BETWEEN)
            return answer

        print(report(score(answers, read, folder)))
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
