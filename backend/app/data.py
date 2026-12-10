from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import pandas as pd

from app.config import DATASET_PATH

TARGET_COLUMN = "Attrition"
EXPECTED_COLUMNS = [
    "Age", "Attrition", "BusinessTravel", "DailyRate", "Department",
    "DistanceFromHome", "Education", "EducationField", "EmployeeCount",
    "EmployeeNumber", "EnvironmentSatisfaction", "Gender", "HourlyRate",
    "JobInvolvement", "JobLevel", "JobRole", "JobSatisfaction",
    "MaritalStatus", "MonthlyIncome", "MonthlyRate", "NumCompaniesWorked",
    "Over18", "OverTime", "PercentSalaryHike", "PerformanceRating",
    "RelationshipSatisfaction", "StandardHours", "StockOptionLevel",
    "TotalWorkingYears", "TrainingTimesLastYear", "WorkLifeBalance",
    "YearsAtCompany", "YearsInCurrentRole", "YearsSinceLastPromotion",
    "YearsWithCurrManager",
]


class DatasetValidationError(RuntimeError):
    """Raised when the configured CSV cannot be safely used by the app."""


@lru_cache(maxsize=1)
def _read_dataset(path_string: str) -> pd.DataFrame:
    path = Path(path_string)
    if not path.is_file():
        raise DatasetValidationError(
            f"Dataset not found at {path}. Set ATTRITIONIQ_DATASET or restore the supplied CSV."
        )

    try:
        frame = pd.read_csv(path)
    except Exception as exc:  # pragma: no cover - exact parser error depends on file
        raise DatasetValidationError(f"Could not read CSV at {path}: {exc}") from exc

    missing_columns = [column for column in EXPECTED_COLUMNS if column not in frame.columns]
    unexpected_columns = [column for column in frame.columns if column not in EXPECTED_COLUMNS]
    if missing_columns or unexpected_columns:
        details = []
        if missing_columns:
            details.append(f"missing columns: {', '.join(missing_columns)}")
        if unexpected_columns:
            details.append(f"unexpected columns: {', '.join(unexpected_columns)}")
        raise DatasetValidationError("CSV schema mismatch (" + "; ".join(details) + ").")
    if frame.empty:
        raise DatasetValidationError("CSV contains no employee rows.")
    if frame[TARGET_COLUMN].isna().any():
        raise DatasetValidationError("Attrition contains missing labels.")

    labels = set(frame[TARGET_COLUMN].astype(str).unique())
    if not labels.issubset({"Yes", "No"}) or labels != {"Yes", "No"}:
        raise DatasetValidationError(
            f"Attrition must contain both 'Yes' and 'No'; found {sorted(labels)}."
        )
    if frame["EmployeeNumber"].isna().any():
        raise DatasetValidationError("EmployeeNumber contains missing identifiers.")
    if frame["EmployeeNumber"].duplicated().any():
        raise DatasetValidationError("EmployeeNumber must be unique for employee lookups.")

    missing_counts = frame.isna().sum()
    missing_counts = missing_counts[missing_counts > 0]
    if not missing_counts.empty:
        summary = ", ".join(f"{key}: {int(value)}" for key, value in missing_counts.items())
        raise DatasetValidationError(f"CSV contains missing values ({summary}).")

    return frame


def load_dataset() -> pd.DataFrame:
    """Return a safe copy of the validated source dataset."""
    return _read_dataset(str(DATASET_PATH)).copy(deep=True)


def clear_dataset_cache() -> None:
    """Clear cached data; useful in tests or when changing the configured path."""
    _read_dataset.cache_clear()
