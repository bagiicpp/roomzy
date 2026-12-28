"""API contract between backend and mobile (issue #19, CONTEXT.md decision 3).

Mirrored by `mobile/src/lib/api.ts`; changing it needs a PR approved by both.
JSON fields are camelCase; money is integer EUR cents (rent per month,
excluding utilities and deposits). A missing value is null, never 0.

Endpoints:
- `POST /analyze`: AnalyzeRequest -> AnalyzeResponse (one whole Analysis)
- `GET /geocode?q=...`: list[GeocodeResult]; 503 `geocoder_unavailable`
- `GET /model`: ModelInfo; 503 `model_unavailable`
- `POST /listing-picture`: one picture -> ListingPictureValues (#90)

`/listing-picture` takes the raw picture as the request body, with Content-Type
`image/jpeg` or `image/png` and at most MAX_PICTURE_BYTES. It answers:
- 413 `picture_too_large`, 415 `picture_not_accepted` (another format, or not a picture)
- 422 `nothing_read`: a fine picture, but no form value was found in it
- 503 `reader_busy` (another picture is being read), 503 `reader_failed` (also a time-out)

`/analyze`, `/geocode` and `/listing-picture` answer 429 `rate_limited` with a Retry-After header
(seconds) when one client sends too many requests (#39). The error body is
FastAPI's `{"detail": "<code>"}`.
"""

from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

# Must match AMENITIES in mobile/src/lib/preferences.ts.
AmenityCode = Literal["balcony", "lift", "furnished", "parking"]
ScoreComponentName = Literal["affordability", "size", "location", "amenities"]
TravelMode = Literal["walk", "bike", "transit", "car"]
EstimateUnavailableReason = Literal["outside_coverage", "model_unavailable"]
ComponentUnavailableReason = Literal["preference_not_set", "data_unavailable"]
ServiceCategory = Literal["grocery", "transit_stop", "pharmacy", "gym"]
TravelTimesUnavailableReason = Literal["destination_not_set", "provider_unavailable"]
NearbyServicesUnavailableReason = Literal["provider_unavailable"]

MAX_PICTURE_BYTES = 3 * 1024 * 1024

Latitude = Annotated[float, Field(ge=-90, le=90)]
Longitude = Annotated[float, Field(ge=-180, le=180)]


class Schema(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class Destination(Schema):
    label: str
    latitude: Latitude
    longitude: Longitude


class Apartment(Schema):
    latitude: Latitude
    longitude: Longitude
    size_m2: float = Field(gt=0)
    rooms: float = Field(gt=0)
    floor: int | None = None
    building_floors: int | None = Field(default=None, ge=1)
    year_built: int | None = None
    asking_rent_cents: int | None = Field(default=None, gt=0)
    # Present (true), absent (false); a code left out is unknown.
    # balcony and lift are model inputs.
    amenities: dict[AmenityCode, bool] = {}


class Preferences(Schema):
    budget_cents: int | None = Field(default=None, gt=0)
    target_size_m2: float | None = Field(default=None, gt=0)
    destination: Destination | None = None
    amenities: list[AmenityCode] = []
    # Relative score component weights; a component left out uses its v1 default.
    weights: dict[ScoreComponentName, Annotated[int, Field(ge=0, le=100)]] = {}


class AnalyzeRequest(Schema):
    apartment: Apartment
    preferences: Preferences = Preferences()


class ScoreComponent(Schema):
    name: ScoreComponentName
    value: float | None = Field(ge=0, le=10)  # null when unavailable
    weight: float = Field(ge=0, le=1)
    unavailable_reason: ComponentUnavailableReason | None = None


class Suitability(Schema):
    score: float | None = Field(ge=0, le=10)  # null when no component is available
    components: list[ScoreComponent]


class TravelTime(Schema):
    mode: TravelMode
    minutes: float = Field(ge=0)


class NearbyService(Schema):
    # Within walking distance (1 km straight line) of the apartment.
    category: ServiceCategory
    count: int = Field(ge=0)
    nearest_name: str | None  # null when count is 0 or the place has no name
    # walking; null when count is 0 or the walking distance is unavailable
    nearest_distance_m: float | None = Field(ge=0)


class LocationResults(Schema):
    # To the preferred destination; null when unavailable, with the reason.
    travel_times: list[TravelTime] | None
    travel_times_unavailable_reason: TravelTimesUnavailableReason | None = None
    # One per category, always all four; null when unavailable, with the reason.
    nearby_services: list[NearbyService] | None
    nearby_services_unavailable_reason: NearbyServicesUnavailableReason | None = None
    # Data credits the app has to show next to these results.
    attribution: list[str] = []


class FeatureContribution(Schema):
    feature: str  # human-readable group of model inputs, e.g. "Size"
    contribution_cents: int  # signed: how much the group moved the estimate


class Explanation(Schema):
    # The model's average estimate for an apartment of this size in this city.
    base_rent_cents: int
    # Every group, largest absolute contribution first. Always
    # base_rent_cents + sum(contribution_cents) == estimated_rent_cents exactly.
    contributions: list[FeatureContribution]


class RentRange(Schema):
    # Likely range of the rent: the model's 10th to 90th percentile.
    # Always low_cents <= estimated_rent_cents <= high_cents.
    low_cents: int
    high_cents: int


class AnalyzeResponse(Schema):
    estimated_rent_cents: int | None
    estimate_unavailable_reason: EstimateUnavailableReason | None
    # null whenever estimated_rent_cents is null, or the model has no range
    estimated_rent_range: RentRange | None = None
    model_version: str | None  # null when the model is unavailable
    # Asking minus estimated rent; null if either is missing.
    rent_difference_cents: int | None
    explanation: Explanation | None  # null whenever estimated_rent_cents is null
    suitability: Suitability
    location: LocationResults
    analyzed_at: datetime


class GeocodeResult(Schema):
    label: str
    latitude: Latitude
    longitude: Longitude
    city: str | None  # null outside coverage


class FeatureImportance(Schema):
    feature: str
    importance: float


class ModelInfo(Schema):
    version: str
    validation_mae_cents: int
    feature_importance: list[FeatureImportance]


class ListingPictureValues(Schema):
    # Form values read from a listing picture; null when not read, never guessed.
    # At least one is set. The limits are those of Apartment.
    address_text: str | None = None  # a search text, never a chosen location
    asking_rent_cents: int | None = Field(default=None, gt=0)
    # Whether the listing says the rent includes utilities; null when it doesn't say.
    utilities_included: bool | None = None
    size_m2: float | None = Field(default=None, gt=0)
    rooms: float | None = Field(default=None, gt=0)
    floor: int | None = None  # 0 is the ground floor
    building_floors: int | None = Field(default=None, ge=1)
    year_built: int | None = None
    # Only amenities the listing mentions; a code left out is unknown.
    amenities: dict[AmenityCode, bool] = {}
