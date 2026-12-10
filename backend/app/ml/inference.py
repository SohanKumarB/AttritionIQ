from __future__ import annotations

from functools import lru_cache
from typing import Any

import joblib
import pandas as pd

from app.config import MODEL_PATH
from app.data import load_dataset
from app.ml.features import get_feature_columns, normalize_feature_payload


class ModelUnavailableError(RuntimeError):
    pass


@lru_cache(maxsize=1)
def load_model_artifact(path_string: str | None = None) -> dict[str, Any]:
    path = MODEL_PATH if path_string is None else MODEL_PATH.__class__(path_string)
    if not path.is_file():
        raise ModelUnavailableError("Model artifact is missing. Run the training command first.")
    try:
        artifact = joblib.load(path)
    except Exception as exc:  # pragma: no cover - file corruption dependent
        raise ModelUnavailableError(f"Could not load model artifact: {exc}") from exc
    if not isinstance(artifact, dict) or "pipeline" not in artifact or "feature_columns" not in artifact:
        raise ModelUnavailableError("Model artifact has an unexpected format. Retrain the model.")
    return artifact


def predict_features(payload: dict[str, Any]) -> dict[str, Any]:
    frame = load_dataset()
    artifact = load_model_artifact()
    feature_columns = list(artifact["feature_columns"])
    normalized = normalize_feature_payload(payload, frame, feature_columns)
    row = pd.DataFrame([normalized], columns=feature_columns)
    probability = float(artifact["pipeline"].predict_proba(row)[0, 1])
    threshold = float(artifact["threshold"])
    return {
        "attrition_probability": probability,
        "decision_threshold": threshold,
        "prediction": "Yes" if probability >= threshold else "No",
        "risk_status": "At risk" if probability >= threshold else "Below threshold",
        "model_name": artifact.get("model_name", "Attrition model"),
    }


def predict_employee(employee_number: int) -> dict[str, Any]:
    frame = load_dataset()
    match = frame.loc[frame["EmployeeNumber"] == employee_number]
    if match.empty:
        raise KeyError(f"EmployeeNumber {employee_number} was not found in the uploaded dataset.")
    row = match.iloc[0]
    feature_columns = get_feature_columns(frame)
    payload = {column: row[column] for column in feature_columns}
    result = predict_features(payload)
    artifact = load_model_artifact()
    training_ids = set(artifact.get("training_employee_numbers", []))
    holdout_ids = set(artifact.get("holdout_employee_numbers", []))
    result["employee_number"] = int(employee_number)
    result["input_source"] = "uploaded_dataset_record"
    if employee_number in training_ids:
        result["scoring_context"] = "training_sample"
    elif employee_number in holdout_ids:
        result["scoring_context"] = "held_out_sample"
    else:
        result["scoring_context"] = "not_in_training_or_holdout"
    return result
