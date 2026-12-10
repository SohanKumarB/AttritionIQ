from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import RandomForestClassifier
from sklearn.inspection import permutation_importance
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    balanced_accuracy_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_curve,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold, cross_val_predict, cross_val_score, train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

from app.config import ARTIFACT_DIR, METRICS_PATH, MODEL_PATH
from app.data import TARGET_COLUMN, load_dataset
from app.ml.features import EXCLUDED_FEATURES, SENSITIVE_COLUMNS, get_feature_columns

RANDOM_STATE = 42
TEST_SIZE = 0.20
CV_FOLDS = 5


def build_pipeline(model, numeric_columns: list[str], categorical_columns: list[str]) -> Pipeline:
    transformer = ColumnTransformer(
        transformers=[
            ("numeric", StandardScaler(), numeric_columns),
            ("categorical", OneHotEncoder(handle_unknown="ignore"), categorical_columns),
        ],
        remainder="drop",
    )
    return Pipeline([("preprocess", transformer), ("model", model)])


def choose_f1_threshold(y_true: np.ndarray, probabilities: np.ndarray) -> float:
    precision, recall, thresholds = precision_recall_curve(y_true, probabilities)
    if len(thresholds) == 0:
        return 0.5
    denominator = precision[:-1] + recall[:-1]
    f1_values = np.divide(
        2 * precision[:-1] * recall[:-1],
        denominator,
        out=np.zeros_like(denominator),
        where=denominator != 0,
    )
    return float(thresholds[int(np.argmax(f1_values))])


def _fairness_metrics(
    sensitive_test: pd.DataFrame, y_true: np.ndarray, y_pred: np.ndarray
) -> dict[str, list[dict[str, float | int | str | None]]]:
    result: dict[str, list[dict[str, float | int | str | None]]] = {}
    for column in SENSITIVE_COLUMNS:
        groups = []
        for value in sorted(sensitive_test[column].astype(str).unique()):
            mask = sensitive_test[column].astype(str).to_numpy() == value
            group_y = y_true[mask]
            group_pred = y_pred[mask]
            positives = int(group_y.sum())
            predicted_positive = int(group_pred.sum())
            groups.append({
                "group": value,
                "employees": int(mask.sum()),
                "actual_attrition_rate": round(float(group_y.mean() * 100), 2) if mask.any() else 0.0,
                "flag_rate": round(float(group_pred.mean() * 100), 2) if mask.any() else 0.0,
                "recall": round(float(((group_y == 1) & (group_pred == 1)).sum() / positives), 4) if positives else None,
                "false_positive_rate": round(float(((group_y == 0) & (group_pred == 1)).sum() / int((group_y == 0).sum())), 4) if int((group_y == 0).sum()) else None,
                "flagged": predicted_positive,
            })
        result[column] = groups
    return result


def train_and_evaluate() -> dict:
    frame = load_dataset()
    feature_columns = get_feature_columns(frame)
    if not feature_columns:
        raise RuntimeError("No eligible prediction features remain after leakage/sensitive-field exclusions.")

    X = frame[feature_columns].copy()
    y = frame[TARGET_COLUMN].eq("Yes").astype(int)
    numeric_columns = [column for column in feature_columns if pd.api.types.is_numeric_dtype(X[column])]
    categorical_columns = [column for column in feature_columns if column not in numeric_columns]

    X_train, X_test, y_train, y_test, sensitive_train, sensitive_test = train_test_split(
        X,
        y,
        frame[list(SENSITIVE_COLUMNS)],
        test_size=TEST_SIZE,
        random_state=RANDOM_STATE,
        stratify=y,
    )

    try:
        # scikit-learn 1.10 renamed inverse regularization strength C to alpha.
        logistic_model = LogisticRegression(
            alpha=2.0, class_weight="balanced", max_iter=3000, random_state=RANDOM_STATE
        )
    except TypeError:  # compatibility with scikit-learn < 1.10
        logistic_model = LogisticRegression(
            C=0.5, class_weight="balanced", max_iter=3000, random_state=RANDOM_STATE
        )

    candidates = {
        "Balanced logistic regression": logistic_model,
        "Balanced random forest": RandomForestClassifier(
            n_estimators=350,
            min_samples_leaf=3,
            max_features="sqrt",
            class_weight="balanced_subsample",
            random_state=RANDOM_STATE,
            n_jobs=-1,
        ),
    }
    cv = StratifiedKFold(n_splits=CV_FOLDS, shuffle=True, random_state=RANDOM_STATE)
    candidate_pipelines = {
        name: build_pipeline(model, numeric_columns, categorical_columns)
        for name, model in candidates.items()
    }

    candidate_scores = []
    for name, pipeline in candidate_pipelines.items():
        scores = cross_val_score(
            pipeline, X_train, y_train, cv=cv, scoring="average_precision", n_jobs=1
        )
        candidate_scores.append({
            "name": name,
            "mean_average_precision": float(np.mean(scores)),
            "std_average_precision": float(np.std(scores)),
            "fold_scores": [float(score) for score in scores],
        })
    candidate_scores.sort(key=lambda item: item["mean_average_precision"], reverse=True)
    selected_name = candidate_scores[0]["name"]
    selected_pipeline = candidate_pipelines[selected_name]

    # Tune the operating threshold only from out-of-fold predictions on training data.
    oof_probabilities = cross_val_predict(
        selected_pipeline, X_train, y_train, cv=cv, method="predict_proba", n_jobs=1
    )[:, 1]
    threshold = choose_f1_threshold(y_train.to_numpy(), oof_probabilities)

    selected_pipeline.fit(X_train, y_train)
    test_probabilities = selected_pipeline.predict_proba(X_test)[:, 1]
    test_predictions = (test_probabilities >= threshold).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, test_predictions, labels=[0, 1]).ravel()
    test_metrics = {
        "roc_auc": float(roc_auc_score(y_test, test_probabilities)),
        "pr_auc": float(average_precision_score(y_test, test_probabilities)),
        "precision": float(precision_score(y_test, test_predictions, zero_division=0)),
        "recall": float(recall_score(y_test, test_predictions, zero_division=0)),
        "f1": float(f1_score(y_test, test_predictions, zero_division=0)),
        "balanced_accuracy": float(balanced_accuracy_score(y_test, test_predictions)),
        "accuracy": float(accuracy_score(y_test, test_predictions)),
        "brier_score": float(brier_score_loss(y_test, test_probabilities)),
        "threshold": threshold,
        "confusion_matrix": {"true_negative": int(tn), "false_positive": int(fp), "false_negative": int(fn), "true_positive": int(tp)},
        "classification_report": classification_report(
            y_test, test_predictions, labels=[0, 1], target_names=["No", "Yes"],
            output_dict=True, zero_division=0,
        ),
    }

    # Permutation importance is computed on the held-out sample and is descriptive.
    importance = permutation_importance(
        selected_pipeline,
        X_test,
        y_test,
        n_repeats=4,
        random_state=RANDOM_STATE,
        scoring="average_precision",
        n_jobs=1,
    )
    feature_importance = [
        {"feature": feature, "importance": float(score)}
        for feature, score in zip(feature_columns, importance.importances_mean)
    ]
    feature_importance.sort(key=lambda item: item["importance"], reverse=True)

    majority_baseline = {
        "accuracy": float((y_test == 0).mean()),
        "recall": 0.0,
        "precision": 0.0,
        "f1": 0.0,
    }
    metrics = {
        "model_name": selected_name,
        "selection_metric": "mean 5-fold cross-validated average precision",
        "threshold_method": "F1-maximizing threshold from out-of-fold training predictions",
        "threshold": threshold,
        "cv_folds": CV_FOLDS,
        "candidate_scores": candidate_scores,
        "test": test_metrics,
        "majority_class_baseline": majority_baseline,
        "fairness_test_metrics": _fairness_metrics(
            sensitive_test.reset_index(drop=True), y_test.to_numpy(), test_predictions
        ),
        "feature_importance": feature_importance,
        "feature_count": len(feature_columns),
        "feature_columns": feature_columns,
        "excluded_from_individual_scoring": sorted(EXCLUDED_FEATURES),
        "sensitive_fields_for_aggregate_audit_only": list(SENSITIVE_COLUMNS),
        "train_rows": int(len(X_train)),
        "test_rows": int(len(X_test)),
        "train_attrition_yes": int(y_train.sum()),
        "test_attrition_yes": int(y_test.sum()),
        "random_state": RANDOM_STATE,
        "trained_at": datetime.now(timezone.utc).isoformat(),
        "data_rows": int(len(frame)),
    }

    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump({
        "pipeline": selected_pipeline,
        "feature_columns": feature_columns,
        "threshold": threshold,
        "model_name": selected_name,
        "trained_at": metrics["trained_at"],
        "training_employee_numbers": frame.loc[X_train.index, "EmployeeNumber"].astype(int).tolist(),
        "holdout_employee_numbers": frame.loc[X_test.index, "EmployeeNumber"].astype(int).tolist(),
    }, MODEL_PATH)
    METRICS_PATH.write_text(json.dumps(metrics, indent=2, allow_nan=False), encoding="utf-8")
    return metrics


if __name__ == "__main__":
    results = train_and_evaluate()
    print(json.dumps({
        "model_name": results["model_name"],
        "threshold": results["threshold"],
        "test": results["test"],
        "candidate_scores": results["candidate_scores"],
    }, indent=2))
