from __future__ import annotations

from fastapi.testclient import TestClient

from app.data import load_dataset
from app.main import app
from app.ml.features import SENSITIVE_COLUMNS, get_feature_columns
from app.ml.inference import load_model_artifact


def test_health_and_dashboard_are_dataset_backed():
    frame = load_dataset()
    with TestClient(app) as client:
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["data_rows"] == len(frame) == 1470
        summary = client.get("/api/dashboard/summary").json()
        assert summary["headcount"] == len(frame)
        assert summary["attrition_count"] == int((frame["Attrition"] == "Yes").sum())
        assert summary["data_quality"]["missing_cells"] == 0


def test_feature_policy_excludes_label_ids_constants_and_sensitive_fields():
    frame = load_dataset()
    columns = set(get_feature_columns(frame))
    assert len(columns) == 28
    assert "Attrition" not in columns
    assert "EmployeeNumber" not in columns
    assert not set(SENSITIVE_COLUMNS).intersection(columns)
    assert not {"EmployeeCount", "Over18", "StandardHours"}.intersection(columns)


def test_employee_filters_and_pagination_use_real_records():
    with TestClient(app) as client:
        first = client.get("/api/employees?page=1&page_size=7").json()
        assert first["total"] == 1470
        assert len(first["items"]) == 7
        assert first["items"][0]["EmployeeNumber"] == 1
        overtime = client.get("/api/employees?overtime=Yes&page_size=100").json()
        assert overtime["total"] == 416
        assert all(item["OverTime"] == "Yes" for item in overtime["items"])
        filtered_export = client.get("/api/reports/employees.csv?department=Sales")
        assert filtered_export.status_code == 200
        assert "EmployeeNumber" in filtered_export.text
        assert "Gender" not in filtered_export.text
        assert "MaritalStatus" not in filtered_export.text


def test_analytics_fairness_and_recommendations_are_present():
    with TestClient(app) as client:
        department = client.get("/api/analytics/attrition?dimension=Department").json()
        assert department["employees"] == 1470
        sales = next(row for row in department["groups"] if row["group"] == "Sales")
        assert sales["employees"] == 446
        assert sales["attrition_yes"] == 92
        fairness = client.get("/api/analytics/fairness").json()
        assert set(fairness["groups"]) == {"Gender", "MaritalStatus"}
        assert "excluded from individual risk predictions" in fairness["note"]
        recommendations = client.get("/api/recommendations").json()
        assert recommendations["recommendations"]
        assert all(item.get("evidence") and item.get("action") for item in recommendations["recommendations"])


def test_prediction_validation_metrics_and_downloads():
    with TestClient(app) as client:
        metrics = client.get("/api/model/metrics")
        assert metrics.status_code == 200
        metrics_json = metrics.json()
        assert metrics_json["test"]["roc_auc"] > 0
        assert metrics_json["test"]["pr_auc"] > 0
        assert "Gender" in metrics_json["excluded_from_individual_scoring"]
        assert "MaritalStatus" in metrics_json["excluded_from_individual_scoring"]

        prediction = client.post("/api/predict", json={"employee_number": 1})
        assert prediction.status_code == 200
        body = prediction.json()
        assert 0 <= body["attrition_probability"] <= 1
        assert body["employee_number"] == 1
        assert body["input_source"] == "uploaded_dataset_record"
        assert body["scoring_context"] in {"training_sample", "held_out_sample"}

        invalid = client.post("/api/predict", json={"features": {"Attrition": "Yes"}})
        assert invalid.status_code == 422
        assert "missing" in invalid.json()["detail"]

        schema = client.get("/api/model/schema").json()
        assert schema["feature_count"] == 28
        assert not {"Gender", "MaritalStatus", "Attrition"}.intersection(
            {field["name"] for field in schema["fields"]}
        )
        defaults = {field["name"]: field["default"] for field in schema["fields"]}
        custom = client.post("/api/predict", json={"features": defaults})
        assert custom.status_code == 200
        too_high = dict(defaults)
        age_field = next(field for field in schema["fields"] if field["name"] == "Age")
        too_high["Age"] = age_field["maximum"] + 1
        assert client.post("/api/predict", json={"features": too_high}).status_code == 422
        assert client.get("/api/reports/summary.csv").headers["content-type"].startswith("text/csv")
        assert client.get("/api/reports/model-metrics.json").status_code == 200


def test_saved_train_and_holdout_employee_splits_do_not_overlap():
    artifact = load_model_artifact()
    training_ids = set(artifact["training_employee_numbers"])
    holdout_ids = set(artifact["holdout_employee_numbers"])
    assert len(training_ids) == 1176
    assert len(holdout_ids) == 294
    assert training_ids.isdisjoint(holdout_ids)
    assert len(training_ids | holdout_ids) == 1470


def test_invalid_employee_and_filter_range_return_client_errors():
    with TestClient(app) as client:
        assert client.get("/api/employees/999999").status_code == 404
        assert client.get("/api/employees?min_age=55&max_age=20").status_code == 422
