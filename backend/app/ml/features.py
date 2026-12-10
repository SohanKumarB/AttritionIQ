from __future__ import annotations

import math
from typing import Any

import pandas as pd

from app.data import TARGET_COLUMN

# Sensitive fields remain available to aggregate analytics/fairness checks only.
# They are deliberately absent from individual prediction feature matrices.
SENSITIVE_COLUMNS = ("Gender", "MaritalStatus")
IDENTIFIER_COLUMNS = ("EmployeeNumber",)
CONSTANT_COLUMNS = ("EmployeeCount", "Over18", "StandardHours")
EXCLUDED_FEATURES = frozenset(
    (TARGET_COLUMN, *IDENTIFIER_COLUMNS, *CONSTANT_COLUMNS, *SENSITIVE_COLUMNS)
)


def get_feature_columns(frame: pd.DataFrame) -> list[str]:
    return [column for column in frame.columns if column not in EXCLUDED_FEATURES]


def get_feature_schema(frame: pd.DataFrame) -> list[dict[str, Any]]:
    """Describe prediction inputs and derive form defaults from the real CSV."""
    fields: list[dict[str, Any]] = []
    for column in get_feature_columns(frame):
        series = frame[column]
        if pd.api.types.is_numeric_dtype(series):
            default = float(series.median())
            integer = pd.api.types.is_integer_dtype(series)
            if integer:
                default = int(round(default))
            low = float(series.min())
            high = float(series.max())
            fields.append({
                "name": column,
                "type": "integer" if integer else "number",
                "minimum": int(low) if integer else low,
                "maximum": int(high) if integer else high,
                "default": default,
                "step": 1 if integer else 0.1,
            })
        else:
            values = sorted(series.astype(str).unique().tolist())
            mode = str(series.astype(str).mode().iloc[0])
            fields.append({
                "name": column,
                "type": "category",
                "options": values,
                "default": mode,
            })
    return fields


def normalize_feature_payload(
    payload: dict[str, Any], frame: pd.DataFrame, feature_columns: list[str]
) -> dict[str, Any]:
    """Validate a manually supplied profile against the model's feature contract."""
    missing = [column for column in feature_columns if column not in payload]
    extra = [column for column in payload if column not in feature_columns]
    if missing or extra:
        fragments = []
        if missing:
            fragments.append("missing: " + ", ".join(missing))
        if extra:
            fragments.append("unsupported: " + ", ".join(extra))
        raise ValueError("Profile fields do not match the prediction schema (" + "; ".join(fragments) + ").")

    normalized: dict[str, Any] = {}
    for column in feature_columns:
        value = payload[column]
        source = frame[column]
        if pd.api.types.is_numeric_dtype(source):
            if isinstance(value, bool):
                raise ValueError(f"{column} must be numeric, not a boolean.")
            try:
                numeric = float(value)
            except (TypeError, ValueError) as exc:
                raise ValueError(f"{column} must be a valid number.") from exc
            if not math.isfinite(numeric):
                raise ValueError(f"{column} must be a finite number.")
            lower, upper = float(source.min()), float(source.max())
            if numeric < lower or numeric > upper:
                raise ValueError(f"{column} must be between {lower:g} and {upper:g}, the observed training-data range.")
            if pd.api.types.is_integer_dtype(source):
                if not numeric.is_integer():
                    raise ValueError(f"{column} must be a whole number.")
                normalized[column] = int(numeric)
            else:
                normalized[column] = numeric
        else:
            if not isinstance(value, str):
                raise ValueError(f"{column} must be selected from its available categories.")
            choices = set(source.astype(str).unique())
            if value not in choices:
                raise ValueError(f"{column} must be one of: {', '.join(sorted(choices))}.")
            normalized[column] = value
    return normalized
