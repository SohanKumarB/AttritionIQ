from __future__ import annotations

import io
import json
import logging
from contextlib import asynccontextmanager
from typing import Any

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.config import APP_VERSION, METRICS_PATH, MODEL_PATH
from app.data import DatasetValidationError, load_dataset
from app.ml.features import get_feature_columns, get_feature_schema
from app.ml.inference import ModelUnavailableError, predict_employee, predict_features
from app.schemas import PredictionRequest
from app.services import (
    ANALYTIC_DIMENSIONS,
    EMPLOYEE_LIST_COLUMNS,
    filter_employees,
    get_dashboard_summary,
    get_fairness_summary,
    get_filter_options,
    get_recommendations,
    summarize_dimension,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("attritioniq")


@asynccontextmanager
async def lifespan(_: FastAPI):
    try:
        frame = load_dataset()
        logger.info("Loaded AttritionIQ dataset: %s rows, %s columns", len(frame), len(frame.columns))
    except DatasetValidationError:
        logger.exception("AttritionIQ dataset validation failed")
        raise
    yield


app = FastAPI(
    title="AttritionIQ API",
    description="Data-backed employee retention analytics and decision-support API.",
    version=APP_VERSION,
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _filtered_frame(
    *,
    search: str | None = None,
    department: str | None = None,
    job_role: str | None = None,
    overtime: str | None = None,
    attrition: str | None = None,
    business_travel: str | None = None,
    min_age: int | None = None,
    max_age: int | None = None,
) -> pd.DataFrame:
    if min_age is not None and max_age is not None and min_age > max_age:
        raise HTTPException(status_code=422, detail="min_age must not exceed max_age.")
    return filter_employees(
        load_dataset(), search=search, department=department, job_role=job_role,
        overtime=overtime, attrition=attrition, business_travel=business_travel,
        min_age=min_age, max_age=max_age,
    )


def _csv_download(frame: pd.DataFrame, filename: str) -> StreamingResponse:
    buffer = io.StringIO()
    frame.to_csv(buffer, index=False)
    buffer.seek(0)
    return StreamingResponse(
        iter([buffer.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@app.get("/api/health")
def health() -> dict[str, Any]:
    frame = load_dataset()
    return {
        "status": "ok",
        "version": APP_VERSION,
        "data_loaded": True,
        "data_rows": int(len(frame)),
        "model_ready": MODEL_PATH.is_file() and METRICS_PATH.is_file(),
    }


@app.get("/api/dashboard/summary")
def dashboard_summary() -> dict[str, Any]:
    return get_dashboard_summary(load_dataset())


@app.get("/api/analytics/filters")
def analytics_filters() -> dict[str, list[str]]:
    return get_filter_options(load_dataset())


@app.get("/api/analytics/attrition")
def attrition_analytics(
    dimension: str = Query(default="Department"),
    department: str | None = None,
    job_role: str | None = None,
    overtime: str | None = None,
    attrition: str | None = None,
    business_travel: str | None = None,
    min_age: int | None = Query(default=None, ge=18, le=100),
    max_age: int | None = Query(default=None, ge=18, le=100),
) -> dict[str, Any]:
    if dimension not in ANALYTIC_DIMENSIONS:
        raise HTTPException(
            status_code=422,
            detail=f"Unsupported dimension. Choose from: {', '.join(ANALYTIC_DIMENSIONS)}.",
        )
    frame = _filtered_frame(
        department=department, job_role=job_role, overtime=overtime,
        attrition=attrition, business_travel=business_travel,
        min_age=min_age, max_age=max_age,
    )
    return {
        "dimension": dimension,
        "employees": int(len(frame)),
        "overall_attrition_rate": round(float((frame["Attrition"] == "Yes").mean() * 100), 2) if len(frame) else 0,
        "groups": summarize_dimension(frame, dimension) if len(frame) else [],
    }


@app.get("/api/analytics/fairness")
def fairness_analytics() -> dict[str, Any]:
    frame = load_dataset()
    return {
        "note": "Aggregate subgroup analysis only. Gender and MaritalStatus are excluded from individual risk predictions.",
        "groups": get_fairness_summary(frame),
    }


@app.get("/api/employees")
def list_employees(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = None,
    department: str | None = None,
    job_role: str | None = None,
    overtime: str | None = None,
    attrition: str | None = None,
    business_travel: str | None = None,
    min_age: int | None = Query(default=None, ge=18, le=100),
    max_age: int | None = Query(default=None, ge=18, le=100),
) -> dict[str, Any]:
    filtered = _filtered_frame(
        search=search, department=department, job_role=job_role,
        overtime=overtime, attrition=attrition, business_travel=business_travel,
        min_age=min_age, max_age=max_age,
    ).sort_values("EmployeeNumber")
    total = len(filtered)
    start = (page - 1) * page_size
    records = filtered.iloc[start : start + page_size][EMPLOYEE_LIST_COLUMNS].to_dict(orient="records")
    return {
        "items": records,
        "total": int(total),
        "page": page,
        "page_size": page_size,
        "pages": (total + page_size - 1) // page_size,
    }


@app.get("/api/employees/{employee_number}")
def employee_detail(employee_number: int) -> dict[str, Any]:
    frame = load_dataset()
    matches = frame.loc[frame["EmployeeNumber"] == employee_number]
    if matches.empty:
        raise HTTPException(status_code=404, detail="Employee not found in the uploaded dataset.")
    row = matches.iloc[0]
    feature_columns = get_feature_columns(frame)
    def native(value: Any) -> Any:
        return value.item() if hasattr(value, "item") else value

    profile = {column: native(row[column]) for column in feature_columns}
    detail_columns = [
        "Age", "Department", "JobRole", "OverTime", "BusinessTravel",
        "YearsAtCompany", "TotalWorkingYears", "JobSatisfaction",
        "EnvironmentSatisfaction", "WorkLifeBalance", "MonthlyIncome",
    ]
    return {
        "employee_number": int(employee_number),
        "historical_attrition": str(row["Attrition"]),
        "details": {column: native(row[column]) for column in detail_columns},
        "prediction_profile": profile,
        "note": "The historical label is shown for analysis only and is never passed into prediction.",
    }


@app.get("/api/model/schema")
def model_schema() -> dict[str, Any]:
    frame = load_dataset()
    fields = get_feature_schema(frame)
    return {
        "fields": fields,
        "feature_count": len(fields),
        "excluded_fields": ["Attrition", "EmployeeNumber", "EmployeeCount", "Over18", "StandardHours", "Gender", "MaritalStatus"],
        "note": "Numeric defaults are dataset medians; categorical defaults are dataset modes. Edit before scoring if appropriate.",
    }


@app.get("/api/model/metrics")
def model_metrics() -> dict[str, Any]:
    if not METRICS_PATH.is_file():
        raise HTTPException(status_code=503, detail="Model metrics are not ready. Run the training command first.")
    try:
        return json.loads(METRICS_PATH.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        logger.exception("Failed to read model metrics")
        raise HTTPException(status_code=500, detail="Saved evaluation metrics could not be read.") from exc


@app.post("/api/predict")
def predict(request: PredictionRequest) -> dict[str, Any]:
    try:
        if request.employee_number is not None:
            result = predict_employee(request.employee_number)
        else:
            assert request.features is not None
            result = predict_features(request.features)
            result["input_source"] = "submitted_profile"
        return result
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc).strip("'")) from exc
    except ModelUnavailableError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/api/recommendations")
def recommendations() -> dict[str, Any]:
    frame = load_dataset()
    overall = float((frame["Attrition"] == "Yes").mean() * 100)
    return {
        "overall_attrition_rate": round(overall, 2),
        "employee_count": int(len(frame)),
        "recommendations": get_recommendations(frame),
        "caveat": "Recommendations summarize historical associations in this dataset; validate causes with employees before acting.",
    }


@app.get("/api/reports/employees.csv")
def download_employees_csv(
    search: str | None = None,
    department: str | None = None,
    job_role: str | None = None,
    overtime: str | None = None,
    attrition: str | None = None,
    business_travel: str | None = None,
    min_age: int | None = Query(default=None, ge=18, le=100),
    max_age: int | None = Query(default=None, ge=18, le=100),
) -> StreamingResponse:
    filtered = _filtered_frame(
        search=search, department=department, job_role=job_role,
        overtime=overtime, attrition=attrition, business_travel=business_travel,
        min_age=min_age, max_age=max_age,
    )
    export_columns = [
        "EmployeeNumber", "Age", "Department", "JobRole", "BusinessTravel",
        "OverTime", "YearsAtCompany", "TotalWorkingYears", "JobSatisfaction",
        "WorkLifeBalance", "MonthlyIncome", "Attrition",
    ]
    return _csv_download(filtered[export_columns], "attritioniq-employee-extract.csv")


@app.get("/api/reports/summary.csv")
def download_summary_csv() -> StreamingResponse:
    frame = load_dataset()
    rows = []
    for dimension in ["Department", "JobRole", "OverTime", "BusinessTravel", "TenureBand"]:
        for group in summarize_dimension(frame, dimension):
            rows.append({
                "dimension": dimension,
                "group": group["group"],
                "employees": group["employees"],
                "attrition_yes": group["attrition_yes"],
                "attrition_no": group["attrition_no"],
                "attrition_rate_pct": group["attrition_rate"],
            })
    return _csv_download(pd.DataFrame(rows), "attritioniq-analytics-summary.csv")


@app.get("/api/reports/model-metrics.json")
def download_model_metrics() -> StreamingResponse:
    if not METRICS_PATH.is_file():
        raise HTTPException(status_code=503, detail="Model metrics are not ready. Run the training command first.")
    contents = METRICS_PATH.read_text(encoding="utf-8")
    return StreamingResponse(
        iter([contents]),
        media_type="application/json",
        headers={"Content-Disposition": 'attachment; filename="attritioniq-model-evaluation.json"'},
    )
