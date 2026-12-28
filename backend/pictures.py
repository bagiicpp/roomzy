"""Issue #91: reading a listing picture (picture -> text -> form values).

Neither the picture nor its text is written to disk, logged or kept
(CONTEXT.md decisions 12 and 13): Tesseract gets the picture on stdin and
answers on stdout.

Nothing is guessed: a value that is missing, unclear or contradicted stays
empty, and so does one the mobile form cannot hold. A wrong value is much
worse than an empty one.
"""

import asyncio
import io
import os
import re
from datetime import UTC, datetime

from PIL import Image

from backend.schemas import ListingPictureValues

LANGUAGES = "slv"  # its model also reads English; adding "eng" costs up to two thirds more time
TIMEOUT_SECONDS = 30
# The phone sends at most 1600 px on the longest side. Above this a small file
# could decompress to more memory than Render's 512 MB leaves.
MAX_PIXELS = 6_000_000
FORMATS = {"image/jpeg": ("JPEG", "MPO"), "image/png": ("PNG",)}
# Render has a tenth of a CPU, so /analyze goes first.
NICE = ["nice"] if os.name == "posix" else []


class NotAPicture(Exception):
    pass


class TooLarge(Exception):
    pass


class ReaderFailed(Exception):
    pass


def check(picture: bytes, content_type: str) -> None:
    """Refuses a picture by its header, without decoding any pixels."""
    try:
        with Image.open(io.BytesIO(picture), formats=["JPEG", "PNG"]) as image:
            found, pixels = image.format, image.width * image.height
            image.verify()
    except Image.DecompressionBombError:
        raise TooLarge from None
    except Exception:  # noqa: BLE001 (Pillow raises many types)
        raise NotAPicture from None
    if found not in FORMATS[content_type]:
        raise NotAPicture
    if pixels > MAX_PIXELS:
        raise TooLarge


async def tesseract(picture: bytes) -> str:
    """The picture's text. Tesseract is killed on a time-out or a cancelled request."""
    try:
        process = await asyncio.create_subprocess_exec(
            *NICE, "tesseract", "stdin", "stdout", "-l", LANGUAGES,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.DEVNULL,
            env={**os.environ, "OMP_THREAD_LIMIT": "1"},
        )  # fmt: skip
    except OSError:
        raise ReaderFailed from None
    try:
        text, _ = await asyncio.wait_for(process.communicate(picture), TIMEOUT_SECONDS)
    except TimeoutError:
        raise ReaderFailed from None
    finally:
        if process.returncode is None:
            process.kill()
            await process.wait()
    if process.returncode != 0:
        raise ReaderFailed
    return text.decode("utf-8", errors="replace")


# --- Text -> values ----------------------------------------------------------

# The limits of the mobile form (mobile/src/lib/apartment.ts, preferences.ts and
# the Steppers in analyze.tsx), all within those of Apartment.
MAX_RENT_EUR = 10_000
MAX_SIZE_M2 = 500
MAX_ROOMS = 10
MAX_FLOORS = 50
MIN_YEAR_BUILT = 1800
# Below these an amount or an area is something else (a fee, a storage room).
MIN_RENT_EUR = 100
MIN_SIZE_M2 = 8

NUMBER = (
    r"\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d{1,3}(?: \d{3})+(?:,\d{1,2})?|"
    r"\d{1,3}(?:,\d{3})+(?!\d)(?:\.\d{1,2})?|\d+(?:[.,]\d{1,2})?"
)
CURRENCY = r"(?:€|eur(?:ov|os?)?(?![a-z]))"
AMOUNT = re.compile(
    rf"{CURRENCY} ?(?<![\d.,])({NUMBER})(?![.,]?\d)|(?<![\d.,])({NUMBER}) ?{CURRENCY}"
)
# Utility and fee phrases that don't make the amount next to them something else.
HARMLESS = re.compile(
    r"(?:(?:\+|plus|brez|z|s) (?:vsemi |mesečni |obratovaln\w+ )?stro[šs]k\w*"
    r"|(?:obratovalni )?stro[šs]ki (?:so |še |že )?(?:ni(?:so)? )?(?:vključeni|posebej)"
    r"|brez (?:provizije|varščine|kavcije)|no (?:agency )?(?:fee|deposit|commission))"
    r"(?![^\d€.!?;\n]{0,15}\d)"
)
MONEY_TRAPS = (
    r"varščin|varscin|kavcij|polog|strošk|strosk|provizij|agencij|prodaj|prodam|kupnin|"
    r"rezervacij|\bar[ao]\b|deposit|utilit|costs?\b|fees?\b|commission|ogrevanj|elektrik|internet|"
    r"zavarovanj|na oseb|per person"
)
FEATURE_TRAPS = r"parkir|parking|garaž|garage"
RENT_LABEL = re.compile(
    r"(?:^|[.!?;|,•+] *)(?:mesečna |monthly )?(?:najemnina|cena|rent|price)\b"
)
PER_MONTH = re.compile(r" ?(?:/|na |per )? ?(?:mesec|mesečno|month)")

SIZE = re.compile(
    rf"(?<![\d.,/€])({NUMBER}) ?"
    r"(m ?(?:2|²|\^2)(?![\d])|kvm\b|kvadrat\w*|sqm\b|square met\w+|m[?*°’'\"](?!\w))"
)
SIZE_LABEL = (
    r"velikost|površin|povrsin|kvadratur|size|area|stanovanj|sobn|apartment|flat"
)
SIZE_TRAPS = (
    r"balkon|balcony|teras|terrace|klet|cellar|basement|shramb|atrij|vrt|garden|parcel|"
    r"zemljišč|plot|garaž|garage|parkir|parking|\blož[aeio]\b|loggia|kopalnic|kuhinj|"
    r"spalnic|dnevn|\bsob[aieo]\b|bedroom|bathroom|kitchen"
)

ROOM_WORDS = {
    r"garsonjer|\bstudio(?= (?:apartment|flat))": 1,
    r"enosobn": 1,
    r"enoinpolsobn": 1.5,
    r"dvosobn": 2,
    r"dvoinpolsobn": 2.5,
    r"trisobn": 3,
    r"tr[io]inpolsobn": 3.5,
    r"[šs]tirisobn": 4,
    r"[šs]tiriinpolsobn": 4.5,
    r"petsobn": 5,
}
ROOMS = r"(?<![\d.,/])(\d{1,2}(?:[.,]5)?) ?-? ?(?:sobn|rooms?\b)"

AMENITY_WORDS = {
    "balcony": r"\bbalkon\w*|\blož(?:a|e|i|o)\b|\blodž\w*|\bbalcony|\bloggia",
    "lift": r"\bdvigal(?:o|a|u|om)?\b|\blift(?:a|om|u)?\b|\belevator",
    "furnished": r"\b(?:ne)?opremljen\w*|\b(?:un)?furnished",
    "parking": r"\bparkirišč\w*|\bparkirn\w+ (?:mest|prostor)\w*|\bparking|"
    r"\bgara[žz](?:a|o|e|i|om)\b|\bgaražn\w+ (?:mest|box|boks)\w*|\bgarage",
}
# A clause saying one of these is about something else, or about a possibility.
UNSURE = (
    r"bližin|blizin|okolic|javn|možnost|mozno|doplačil|nearby|\bnear\b|public|possib"
)

YEAR = re.compile(
    r"(?:\bl\.|zgrajen\w*|(?:iz)?gradnj[ae]|letnik|\bbuilt|construct\w+)"
    r"(?: (?:je|bila|bil|in|leta|leto|l\.|year))* ?:? ?((?:18|19|20)\d\d)(?![\d/]|\.\d)"
)
RENOVATION = r"adapt|prenov|obnov|renov|sanir|posodob|refurb"
NOT_BUILDING_YEAR = (
    RENOVATION + r"|objav|vseljiv|posted|oken|okna|streh|fasad|instalacij"
)

STREET = r"(?:ulica|cesta|trg|pot|nabrežje|ul\.|c\.)"
ADDRESS = re.compile(
    r"(?:(?:naslov|lokacija|address) ?:? ?)?"
    r"((?:(?:maribor|ljubljana), )?"
    r"(?=[^\d,]*(?<!\w)" + STREET + r"(?!\w))"
    r"[^\W\d_][^\d,:;!?€]{1,45} \d{1,3} ?[a-z]?"
    r"(?:, ?(?:\d{4} )?[^\W\d_]{3,}(?: [^\W\d_]+)?)?)",
    re.IGNORECASE,
)
NOT_THE_APARTMENT = (
    r"kontakt|contact|agencij|agency|posredn|d\.o\.o|pisarn|sedež|office"
)


def only(values):
    """The value the text agrees on; None when there is none or it contradicts itself."""
    distinct = set(values)
    return distinct.pop() if len(distinct) == 1 else None


def clause(before: str) -> str:
    """The part of `before` after its last punctuation."""
    return re.split(r"[,;|•()!?]|\. ", before)[-1]


def number(text: str) -> float:
    """'1.200', '1 200,50', '45,5' or '45.5' as a float."""
    text = text.replace(" ", "")
    if re.fullmatch(r"\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?", text):
        text = text.replace(".", "")
    elif re.fullmatch(r"\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?", text):  # English
        text = text.replace(",", "")
    return float(text.replace(",", "."))


def labelled(lines: list[str], i: int, before: str) -> str:
    """`before`, with the label from the line above when this line has none."""
    above = lines[i - 1] if i else ""
    bare = not re.search(r"[a-zčšž]", before) and not re.search(r"\d", above)
    return f"{above} {before}" if above and bare and len(above) <= 30 else before


def rent(lines: list[str]) -> int | None:
    found, preferred = [], []
    for i, line in enumerate(lines):
        line = HARMLESS.sub("", line)
        end = 0
        for match in AMOUNT.finditer(line):
            before, after = line[end : match.start()], line[match.end() :]
            end = match.end()
            text = match[1] or match[2]
            # "2 650 €" may be two numbers: trust a space only after a label.
            if " " in text and before.strip() and not before.rstrip().endswith(":"):
                return None
            value = number(text)
            context = labelled(lines, i, before)
            label = None
            for label in RENT_LABEL.finditer(context):
                pass
            since_label = context[label.end() :] if label else context
            if (
                value < MIN_RENT_EUR
                or re.search(MONEY_TRAPS, since_label)
                or re.search(FEATURE_TRAPS, clause(since_label))
                or re.search(r"(?:/|na |per ) ?m(?![a-zčšž])|\+ ?$|\d ?(?:-|–|do|to) ?$", before)
                or re.match(r" ?(?:/|na |per ) ?(?:m(?![a-zčšž])|dan|noč|teden|leto|day|night)", after)
                or re.match(rf" ?(?:za )?(?:{MONEY_TRAPS})", after)
            ):  # fmt: skip
                continue
            found.append(value)
            if label or PER_MONTH.match(after):
                preferred.append(value)
    value = only(preferred or found)
    # The form takes whole euros only.
    if value is None or value > MAX_RENT_EUR or value != int(value):
        return None
    return int(value)


def size(lines: list[str]) -> float | None:
    found, preferred = [], []
    for i, line in enumerate(lines):
        end = 0
        for match in SIZE.finditer(line):
            before, after = line[end : match.start()], line[match.end() :]
            end = match.end()
            context = labelled(lines, i, before)
            # OCR's "m?" for m² could be a distance, so it needs a size word.
            if match[2][-1] in "?*°’'\"" and not re.search(SIZE_LABEL, line):
                continue
            if re.search(SIZE_TRAPS, clause(context)) or re.match(
                rf" ?(?:velik\w+ )?(?:{SIZE_TRAPS})", after
            ):
                continue
            value = number(match[1])
            if value < MIN_SIZE_M2:
                continue
            found.append(value)
            if re.search(SIZE_LABEL, context):
                preferred.append(value)
    values = preferred or found
    # "65 m2" in a title and "65,3 m2" in the details are the same size.
    if not values or max(values) - min(values) >= 1:
        return None
    value = max(values, key=lambda v: (v != int(v), v))
    return value if value <= MAX_SIZE_M2 else None


def rooms(text: str) -> float | None:
    found = [number(m) for m in re.findall(ROOMS, text)]
    found += [n for word, n in ROOM_WORDS.items() if re.search(word, text)]
    value = only(found)
    return value if value is not None and 1 <= value <= MAX_ROOMS else None


def floors(lines: list[str]) -> tuple[int | None, int | None]:
    floor, building = [], []
    of = r"(?:/|od|of)"
    n = r"(?<![\d.,/])(\d{1,2})"
    end = r"(?![\d/]|[.,]\d)"  # "3/5/2026" is a date
    pairs = (
        rf"(?:nadstropje|etaža|\bfloor) ?:? ?{n}\.? ?{of} ?(\d{{1,2}}){end}",
        rf"{n}\.? ?{of} ?(\d{{1,2}})\.? (?:nadstr|nad\.|etaž|floor)",
    )
    for i, line in enumerate(lines):
        line = labelled(lines, i, line)
        for pattern in pairs:
            for a, b in re.findall(pattern, line):
                floor.append(int(a))
                building.append(int(b))
        for b in re.findall(
            rf"(?<![\w.])(?:p|pr|pritličje) ?/ ?(\d{{1,2}}){end}", line
        ):
            floor.append(0)
            building.append(int(b))
        floor += map(int, re.findall(rf"{n} ?\. ?(?:nadstr|nad\.)", line))
        floor += map(int, re.findall(rf"{n} ?(?:st|nd|rd|th) floor", line))
        floor += map(
            int,
            re.findall(
                rf"(?<!število )(?:nadstropje|\bfloor) ?:? ?{n}{end}(?! ?{of} ?\d)",
                line,
            ),
        )
        for match in re.finditer(r"pritličj|ground floor", line):
            if not re.search(
                rf"shramb|klet|{FEATURE_TRAPS}|trgovin|lokal",
                clause(line[: match.start()]),
            ):
                floor.append(0)
        building += map(int, re.findall(rf"{n} ?-? ?(?:nadstropn|storey|story)", line))
        building += map(
            int,
            re.findall(
                rf"(?:število nadstropij|nadstropij v stavbi|building floors) ?:? ?{n}{end}",
                line,
            ),
        )
        building += map(int, re.findall(rf"(?:ima|od) {n} nadstropij", line))
    low, high = only(floor), only(building)
    # Contradicting readings, or a floor above the roof: neither can be trusted.
    if len(set(floor)) > 1 or len(set(building)) > 1:
        return None, None
    if low is not None and high is not None and low > high:
        return None, None
    if low is not None and low > MAX_FLOORS:
        low = None
    if high is not None and not 1 <= high <= MAX_FLOORS:
        high = None
    return low, high


def year_built(lines: list[str], current_year: int) -> int | None:
    found = []
    for i, line in enumerate(lines):
        line = labelled(lines, i, line)
        for match in YEAR.finditer(line):
            if re.search(NOT_BUILDING_YEAR, clause(line[: match.start()])):
                continue
            if re.match(rf" ?(?:{RENOVATION})", line[match.end() :]):
                continue
            found.append(int(match[1]))
    value = only(found)
    if value is None or not MIN_YEAR_BUILT <= value <= current_year:
        return None
    return value


def utilities_included(text: str) -> bool | None:
    costs = r"(?:vsi |obratovalni |mesečni )?stro[šs]ki"
    excluded = (
        rf"{costs} (?:še )?(?:niso|ni) (?:všteti|vključeni|zajeti)|{costs} niso v ceni|"
        rf"(?:niso|ni) (?:všteti|vključeni|zajeti) {costs}|"
        rf"(?:\+|plus|brez) ?(?:vs\w+ )?(?:obratovaln\w+ |mesečn\w+ )?(?:stro[šs]k|utilit)|"
        rf"{costs} (?:se )?(?:plač\w+ )?posebej|ne vključuje\w* stro[šs]k|"
        r"utilities (?:are )?(?:not included|extra)|excluding utilities|not including utilities"
    )
    included = (
        rf"{costs} (?:so )?(?:že )?(?:všteti|vključeni|zajeti)(?! niso)|"
        r"(?<!ni )(?<!niso )(?:vključno s|z vključenimi) (?:vsemi )?stro[šs]ki|"
        rf"v (?:ceni|najemnini) so (?:že )?(?:vključeni )?{costs}|"
        r"(?<!not )including utilities|utilities (?:are )?included|bills included"
    )
    no, yes = re.search(excluded, text), re.search(included, text)
    if bool(no) == bool(yes) or re.search(r"stro[šs]k[^.\n]*(?:razen|except)", text):
        return None
    return bool(yes)


def amenities(lines: list[str]) -> dict[str, bool]:
    found: dict[str, set[bool]] = {code: set() for code in AMENITY_WORDS}
    for line in lines:
        for part in re.split(r"[,;|•()!?+]|\. ", line):
            if re.search(UNSURE, part):
                continue
            for code, words in AMENITY_WORDS.items():
                for match in re.finditer(words, part):
                    before, after = part[: match.start()], part[match.end() :]
                    word = match[0]
                    if code == "furnished" and (
                        re.search(r"delno|deloma|partly|partially|semi|kuhinj|kopalnic|kitchen", part)
                        or re.match(r" (?:z|s|with) ", after)
                    ):  # fmt: skip
                        continue
                    negated = re.search(
                        r"\b(?:brez|ni|nima|nimamo|no|not|without)(?: \w+ (?:in|ali|or|and))? (?:\w+ )?$",
                        before,
                    ) or re.match(r"(?: (?:in|and) \w+)? ?:? ?(?:ne|ni|no)\b", after)
                    opposite = word.startswith(("neopremljen", "unfurnished"))
                    found[code].add(not (negated or opposite))
    return {code: seen.pop() for code, seen in found.items() if len(seen) == 1}


def address(lines: list[str]) -> str | None:
    found = []
    for i, line in enumerate(lines):
        above = lines[i - 1] if i else ""
        if re.search(NOT_THE_APARTMENT, f"{above}\n{line}".lower()):
            continue
        # Drops a map pin or bullet that OCR read as punctuation.
        line = re.sub(r"^[^\w]+|[ .|]+$", "", line)
        if len(line) <= 80 and (match := ADDRESS.fullmatch(line)):
            found.append(match[1])
    return only(found)


def values(text: str, current_year: int | None = None) -> ListingPictureValues | None:
    """The form values in a picture's text; None when there is not a single one."""
    text = re.sub(r"(?<=\d),[-–—]+", "", text.replace("\u00a0", " "))
    original = [
        line for line in (" ".join(raw.split()) for raw in text.splitlines()) if line
    ]
    lines = [line.lower() for line in original]
    lowered = "\n".join(lines)
    floor, building_floors = floors(lines)
    rent_eur = rent(lines)
    read = ListingPictureValues(
        address_text=address(original),
        asking_rent_cents=None if rent_eur is None else rent_eur * 100,
        utilities_included=utilities_included(lowered),
        size_m2=size(lines),
        rooms=rooms(lowered),
        floor=floor,
        building_floors=building_floors,
        year_built=year_built(lines, current_year or datetime.now(UTC).year),
        amenities=amenities(lines),
    )
    return None if read == ListingPictureValues() else read
