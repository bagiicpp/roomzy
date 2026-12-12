from contextlib import asynccontextmanager
from datetime import UTC, datetime

from fastapi import FastAPI, HTTPException, Request

from backend import inference
from backend.schemas import (
    AnalyzeRequest,
    AnalyzeResponse,
    LocationResults,
    ModelInfo,
    Suitability,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.rent_model = inference.load()
    yield


app = FastAPI(title="Roomzy API", lifespan=lifespan)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/analyze")
def analyze(body: AnalyzeRequest, request: Request) -> AnalyzeResponse:
    model = request.app.state.rent_model
    apartment = body.apartment
    estimate, reason = inference.estimate_rent(model, apartment)
    asking = apartment.asking_rent_cents
    return AnalyzeResponse(
        estimated_rent_cents=estimate,
        estimate_unavailable_reason=reason,
        model_version=model.version if model else None,
        rent_difference_cents=None
        if estimate is None or asking is None
        else asking - estimate,
        suitability=Suitability(score=None, components=[]),  # scoring is #22
        location=LocationResults(travel_times=None, nearby_services=None),  # #28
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
