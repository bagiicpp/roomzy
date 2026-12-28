import asyncio
from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import Depends, FastAPI, HTTPException, Query, Request, Response

from backend import geocode, inference, location, pictures, ratelimit, scoring
from backend.schemas import (
    MAX_PICTURE_BYTES,
    AnalyzeRequest,
    AnalyzeResponse,
    GeocodeResult,
    ListingPictureValues,
    ModelInfo,
)

# Issue #39: per-client requests per minute. /analyze is the costly one (up to
# two OpenRouteService matrix calls); /geocode runs as the student types.
ANALYZE_PER_MINUTE = 10
GEOCODE_PER_MINUTE = 60
# Reading one picture can take most of the CPU for a while (#91).
PICTURE_PER_MINUTE = 6


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.limits = {
        "analyze": ratelimit.RateLimiter(ANALYZE_PER_MINUTE, 60),
        "geocode": ratelimit.RateLimiter(GEOCODE_PER_MINUTE, 60),
        "picture": ratelimit.RateLimiter(PICTURE_PER_MINUTE, 60),
    }
    app.state.reader = asyncio.Lock()  # one picture is read at a time
    app.state.rent_model = inference.load()
    with geocode.client() as http, location.client() as location_http:
        app.state.geocode_client = http
        app.state.location_client = location_http
        yield


app = FastAPI(title="Roomzy API", lifespan=lifespan)


def limited(endpoint: str):
    def check(request: Request) -> None:
        request.app.state.limits[endpoint].check(ratelimit.client_id(request))

    return Depends(check)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/analyze", dependencies=[limited("analyze")])
def analyze(body: AnalyzeRequest, request: Request) -> AnalyzeResponse:
    model = request.app.state.rent_model
    apartment = body.apartment
    estimate, reason = inference.estimate_rent(model, apartment)
    asking = apartment.asking_rent_cents
    destination = body.preferences.destination
    results = location.lookup(
        request.app.state.location_client,
        (apartment.latitude, apartment.longitude),
        (destination.latitude, destination.longitude) if destination else None,
    )
    return AnalyzeResponse(
        estimated_rent_cents=estimate,
        estimate_unavailable_reason=reason,
        estimated_rent_range=None
        if estimate is None
        else inference.estimate_range(model, apartment, estimate),
        model_version=model.version if model else None,
        rent_difference_cents=None
        if estimate is None or asking is None
        else asking - estimate,
        explanation=None
        if estimate is None
        else inference.explain(model, apartment, estimate),
        suitability=scoring.suitability(apartment, body.preferences, results),
        location=results,
        analyzed_at=datetime.now(UTC),
    )


@app.get("/model")
def model_info(request: Request) -> ModelInfo:
    model = request.app.state.rent_model
    if model is None:
        raise HTTPException(status_code=503, detail="model_unavailable")
    return ModelInfo(
        version=model.version,
        validation_mae_cents=model.validation_mae_cents,
        feature_importance=model.feature_importance,
    )


@app.get("/geocode", dependencies=[limited("geocode")])
def geocode_address(
    request: Request, response: Response, q: str = Query(min_length=1)
) -> list[GeocodeResult]:
    try:
        results = geocode.search(request.app.state.geocode_client, q)
    except geocode.GeocoderUnavailable:
        raise HTTPException(status_code=503, detail="geocoder_unavailable")
    # The contract's body is a bare list, so the OSM attribution rides along here.
    response.headers["X-Attribution"] = geocode.ATTRIBUTION
    return results


async def picture_body(request: Request) -> bytes:
    """The request body, given up on as soon as it is too large."""
    too_large = HTTPException(status_code=413, detail="picture_too_large")
    declared = request.headers.get("content-length", "")
    if declared.isdigit() and int(declared) > MAX_PICTURE_BYTES:
        raise too_large
    body = bytearray()
    async for chunk in request.stream():
        body += chunk
        if len(body) > MAX_PICTURE_BYTES:
            raise too_large
    return bytes(body)


@app.post("/listing-picture", dependencies=[limited("picture")])
async def listing_picture(request: Request) -> ListingPictureValues:
    """Reads the picture in the request body; it and its text are discarded."""
    content_type = request.headers.get("content-type", "").split(";")[0]
    content_type = content_type.strip().lower()
    if content_type not in pictures.FORMATS:
        raise HTTPException(status_code=415, detail="picture_not_accepted")
    reader = request.app.state.reader
    busy = HTTPException(status_code=503, detail="reader_busy")
    if reader.locked():
        raise busy
    picture = await picture_body(request)
    # Taken after the upload, so a slow one doesn't hold up everyone else.
    if reader.locked():
        raise busy
    async with reader:
        try:
            pictures.check(picture, content_type)
            values = pictures.values(await pictures.tesseract(picture))
        except pictures.TooLarge:
            raise HTTPException(status_code=413, detail="picture_too_large")
        except pictures.NotAPicture:
            raise HTTPException(status_code=415, detail="picture_not_accepted")
        except Exception:  # noqa: BLE001
            # Not logged: an exception's message could hold the text or a value.
            raise HTTPException(status_code=503, detail="reader_failed") from None
    if values is None:
        raise HTTPException(status_code=422, detail="nothing_read")
    return values
