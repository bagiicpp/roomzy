"""Issue #89 spike: how well Tesseract reads listing pictures, and what it costs.

Two parts:

- A small service that reads one picture with Tesseract (English and Slovenian)
  and answers the form values it found, the seconds it took and Tesseract's
  peak memory. Built with Dockerfile.pictures; never part of the API.
- A measuring script that shrinks each test picture to a few sizes, as the
  phone would, sends it to the service and prints totals only: per field and
  per kind of picture, how often the value was right, wrong or left empty.

The test pictures show other people's listings, so they are never committed
and the script never prints the text or the values it read. Run:

    docker build -f Dockerfile.pictures -t roomzy-pictures .
    docker run --rm -p 8001:8000 roomzy-pictures
    uv run --group pictures python -m backend.picture_spike <pictures-folder> <answers.csv> [service-url]

answers.csv has one row per picture; a value left empty means the picture
doesn't show it (a value read anyway counts as wrong):

    file,kind,asking_rent_eur,size_m2,rooms,address
    a.png,screenshot,650,45.5,2,Koroška cesta 46
    b.jpg,photo,520,,1.5,
"""

import csv
import io
import os
import re
import statistics
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool

LANGUAGES = "eng+slv"
TESSERACT_TIMEOUT_SECONDS = 60  # #89 moves reading out of the API above 30 s
MAX_SIDES = [1000, 1600, 2400]  # longest side in pixels, as the phone would send
FIELDS = ["asking_rent_eur", "size_m2", "rooms"]
KINDS = ["screenshot", "photo"]
DEFAULT_URL = "http://127.0.0.1:8001"

# --- Reading the text --------------------------------------------------------

NUMBER = r"\d{1,3}(?:[. \u00a0]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?"  # never across lines
RENT = re.compile(rf"(?:€|EUR)\s*({NUMBER})|({NUMBER})\s*(?:€|EUR)", re.IGNORECASE)
SIZE = re.compile(rf"({NUMBER})\s*m\s*(?:2|²|\^2)(?!\d)", re.IGNORECASE)
ROOMS = re.compile(r"(\d(?:[.,]5)?)\s*-?\s*(?:sobn|room)", re.IGNORECASE)
ROOM_WORDS = {
    "garsonjer": 1, "enosobn": 1, "dvosobn": 2, "trisobn": 3, "štirisobn": 4,
    "studio": 1,
}  # fmt: skip
RENT_RANGE_EUR = (100, 5000)
SIZE_RANGE_M2 = (8, 300)


def number(text: str) -> float:
    """'1.200', '1 200,50', '45,5' or '45.5' as a float."""
    text = text.replace(" ", "").replace("\u00a0", "")
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?", text):
        text = text.replace(".", "")
    return float(text.replace(",", "."))


def first_in_range(matches: list[str], low: float, high: float) -> float | None:
    for match in matches:
        value = number(match)
        if low <= value <= high:
            return value
    return None


def form_values(text: str) -> dict[str, float | None]:
    """The form values found in a picture's text; None when not found. Nothing is guessed."""
    rents = [a or b for a, b in RENT.findall(text)]
    rooms = ROOMS.search(text)
    lowered = text.lower()
    room_word = next((n for word, n in ROOM_WORDS.items() if word in lowered), None)
    return {
        "asking_rent_eur": first_in_range(rents, *RENT_RANGE_EUR),
        "size_m2": first_in_range(SIZE.findall(text), *SIZE_RANGE_M2),
        "rooms": number(rooms.group(1)) if rooms else room_word,
    }


def plain(text: str) -> str:
    """Lowercase letters and digits only, without accents, for finding an address."""
    text = unicodedata.normalize("NFKD", text.lower())
    return re.sub(r"[^a-z0-9]", "", text.encode("ascii", "ignore").decode())


def tesseract(picture: bytes) -> tuple[str, float | None]:
    """The picture's text and Tesseract's peak memory in MB (None where the OS can't tell)."""
    with tempfile.TemporaryDirectory() as directory:
        source, output = Path(directory, "picture"), Path(directory, "text")
        source.write_bytes(picture)
        command = ["tesseract", str(source), str(output), "-l", LANGUAGES]
        process = subprocess.Popen(command, stderr=subprocess.DEVNULL)
        # os.wait4 has no timeout of its own.
        timer = threading.Timer(TESSERACT_TIMEOUT_SECONDS, process.kill)
        timer.start()
        if hasattr(os, "wait4"):  # Linux, as on Render: per-process peak memory
            _, status, usage = os.wait4(process.pid, 0)
            process.returncode = os.waitstatus_to_exitcode(status)
            peak_mb = usage.ru_maxrss / 1024  # KB on Linux
        else:
            process.wait()
            peak_mb = None
        timer.cancel()
        if process.returncode != 0:
            raise RuntimeError(f"tesseract exited with {process.returncode}")
        return output.with_suffix(".txt").read_text(encoding="utf-8"), peak_mb


# --- The service -------------------------------------------------------------

app = FastAPI(title="Roomzy picture spike (#89)")


@app.get("/health")
def health() -> dict:
    return {"status": "ok"}


@app.post("/read")
async def read(request: Request, address: str = "") -> dict:
    """Reads the picture in the request body. The picture and its text are discarded."""
    picture = await request.body()
    if not picture:
        raise HTTPException(400, "send the picture as the request body")
    started = time.perf_counter()
    try:
        # In a thread, so /health keeps answering meanwhile.
        text, peak_mb = await run_in_threadpool(tesseract, picture)
    except RuntimeError as error:
        raise HTTPException(422, str(error)) from error
    seconds = time.perf_counter() - started
    return {
        "values": form_values(text),
        # The address is compared here, so its text never leaves the service.
        "address_found": bool(address) and plain(address) in plain(text),
        "seconds": round(seconds, 2),
        "tesseract_peak_mb": round(peak_mb, 1) if peak_mb is not None else None,
    }


# --- The measuring script ----------------------------------------------------


def outcome(expected: str, read: float | None, field: str) -> str:
    """right, wrong or empty. With no expected value, only an empty answer is right."""
    if not expected:
        return "right" if read is None else "wrong"
    if read is None:
        return "empty"
    tolerance = 0.5 if field == "size_m2" else 0.01
    return "right" if abs(float(expected) - read) <= tolerance else "wrong"


def shrink(picture: bytes, max_side: int) -> bytes:
    """The picture with its longest side at most max_side, as a JPEG like the phone sends."""
    from PIL import Image, ImageOps  # only in the pictures dependency group

    # Phones store portrait photos sideways with an EXIF tag, which the JPEG below drops.
    image = ImageOps.exif_transpose(Image.open(io.BytesIO(picture))).convert("RGB")
    image.thumbnail((max_side, max_side))
    out = io.BytesIO()
    image.save(out, "JPEG", quality=80)
    return out.getvalue()


def report(results: list[dict]) -> str:
    """Markdown totals for #89: no file names, text or values."""
    lines = []
    for max_side in sorted({r["max_side"] for r in results}):
        attempts = [r for r in results if r["max_side"] == max_side]
        at_size = [r for r in attempts if "outcomes" in r]
        lines += [
            f"### Longest side {max_side} px",
            "",
            f"Failed requests, not in the totals: {len(attempts) - len(at_size)} of {len(attempts)}",
            "",
        ]
        if not at_size:
            continue
        lines += [
            "| Kind | n | Field | Right | Wrong | Empty |",
            "| --- | --- | --- | --- | --- | --- |",
        ]
        for kind in KINDS:
            rows = [r for r in at_size if r["kind"] == kind]
            if not rows:
                continue
            for field in [*FIELDS, "address"]:
                counts = [r["outcomes"][field] for r in rows if field in r["outcomes"]]
                if counts:
                    right, wrong, empty = (
                        counts.count(o) for o in ("right", "wrong", "empty")
                    )
                    lines.append(
                        f"| {kind} | {len(counts)} | {field} | {right} | {wrong} | {empty} |"
                    )
        seconds = [r["seconds"] for r in at_size]
        peaks = [
            r["tesseract_peak_mb"]
            for r in at_size
            if r["tesseract_peak_mb"] is not None
        ]
        kilobytes = [r["kilobytes"] for r in at_size]
        lines += [
            "",
            f"- Seconds per picture: median {statistics.median(seconds):.1f}, max {max(seconds):.1f}",
            f"- Tesseract peak memory: max {max(peaks):.0f} MB"
            if peaks
            else "- Peak memory: unknown",
            f"- Picture sent: median {statistics.median(kilobytes):.0f} KB",
            "",
        ]
    lines.append(
        "Address: right means its text was found in the picture; it is never chosen as the location."
    )
    return "\n".join(lines)


def measure(
    folder: Path, answers_csv: Path, url: str, max_sides: list[int] = MAX_SIDES
) -> str:
    with answers_csv.open(encoding="utf-8-sig", newline="") as f:
        answers = list(csv.DictReader(f))
    results = []
    with httpx.Client(base_url=url, timeout=TESSERACT_TIMEOUT_SECONDS + 60) as http:
        for row in answers:
            if row["kind"] not in KINDS:
                raise ValueError(
                    f"kind must be screenshot or photo, not {row['kind']!r}"
                )
            original = (folder / row["file"]).read_bytes()
            for max_side in max_sides:
                picture = shrink(original, max_side)
                try:
                    response = http.post(
                        "/read", content=picture, params={"address": row["address"]}
                    )
                    response.raise_for_status()
                except httpx.HTTPError as error:
                    # Only the type: the message holds the address.
                    print(f"failed: {type(error).__name__}", file=sys.stderr)
                    results.append({"kind": row["kind"], "max_side": max_side})
                    continue
                answer = response.json()
                outcomes = {f: outcome(row[f], answer["values"][f], f) for f in FIELDS}
                if row["address"]:
                    outcomes["address"] = (
                        "right" if answer["address_found"] else "empty"
                    )
                results.append(
                    {
                        "kind": row["kind"],
                        "max_side": max_side,
                        "outcomes": outcomes,
                        "seconds": answer["seconds"],
                        "tesseract_peak_mb": answer["tesseract_peak_mb"],
                        "kilobytes": len(picture) / 1024,
                    }
                )
            print(
                f"{len(results) // len(max_sides)} of {len(answers)} pictures",
                file=sys.stderr,
            )
    return report(results)


if __name__ == "__main__":
    if len(sys.argv) not in (3, 4):
        sys.exit(__doc__)
    print(
        measure(
            Path(sys.argv[1]),
            Path(sys.argv[2]),
            sys.argv[3] if len(sys.argv) == 4 else DEFAULT_URL,
        )
    )
