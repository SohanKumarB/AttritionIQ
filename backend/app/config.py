from __future__ import annotations

import os
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
DEFAULT_DATASET_PATH = (
    BACKEND_DIR / "data" / "raw" / "WA_Fn-UseC_-HR-Employee-Attrition.csv"
)
DATASET_PATH = Path(os.getenv("ATTRITIONIQ_DATASET", str(DEFAULT_DATASET_PATH))).expanduser()
ARTIFACT_DIR = Path(
    os.getenv("ATTRITIONIQ_ARTIFACT_DIR", str(BACKEND_DIR / "artifacts"))
).expanduser()
MODEL_PATH = Path(
    os.getenv("ATTRITIONIQ_MODEL_PATH", str(ARTIFACT_DIR / "attrition_model.joblib"))
).expanduser()
METRICS_PATH = Path(
    os.getenv("ATTRITIONIQ_METRICS_PATH", str(ARTIFACT_DIR / "evaluation.json"))
).expanduser()

APP_VERSION = "1.0.0"
