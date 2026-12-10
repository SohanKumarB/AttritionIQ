from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from app.ml.features import SENSITIVE_COLUMNS

EMPLOYEE_LIST_COLUMNS = [
    "EmployeeNumber", "Age", "Department", "JobRole", "OverTime",
    "YearsAtCompany", "TotalWorkingYears", "JobSatisfaction",
    "WorkLifeBalance", "Attrition",
]
FILTER_COLUMNS = {
    "department": "Department",
    "job_role": "JobRole",
    "overtime": "OverTime",
    "attrition": "Attrition",
    "business_travel": "BusinessTravel",
}
ANALYTIC_DIMENSIONS = {
    "Department": "Department",
    "JobRole": "JobRole",
    "OverTime": "OverTime",
    "BusinessTravel": "BusinessTravel",
    "EducationField": "EducationField",
    "Gender": "Gender",
    "MaritalStatus": "MaritalStatus",
    "AgeBand": "AgeBand",
    "TenureBand": "TenureBand",
}


def _json_number(value: Any) -> int | float | None:
    if value is None or pd.isna(value):
        return None
    if isinstance(value, (np.integer, int)):
        return int(value)
    if isinstance(value, (np.floating, float)):
        number = float(value)
        return number if np.isfinite(number) else None
    return value


def _with_derived_bands(frame: pd.DataFrame) -> pd.DataFrame:
    result = frame.copy()
    result["AgeBand"] = pd.cut(
        result["Age"], bins=[17, 25, 35, 45, 55, 60],
        labels=["18–25", "26–35", "36–45", "46–55", "56–60"],
        include_lowest=True,
    )
    result["TenureBand"] = pd.cut(
        result["YearsAtCompany"], bins=[-1, 1, 5, 10, 20, 100],
        labels=["0–1 years", "2–5 years", "6–10 years", "11–20 years", "21+ years"],
    )
    return result


def filter_employees(
    frame: pd.DataFrame,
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
    result = frame
    for param, column in FILTER_COLUMNS.items():
        value = locals()[param]
        if value:
            result = result[result[column].astype(str).str.casefold() == value.casefold()]
    if min_age is not None:
        result = result[result["Age"] >= min_age]
    if max_age is not None:
        result = result[result["Age"] <= max_age]
    if search:
        term = search.strip().casefold()
        if term:
            mask = (
                result["EmployeeNumber"].astype(str).str.casefold().str.contains(term, regex=False)
                | result["Department"].astype(str).str.casefold().str.contains(term, regex=False)
                | result["JobRole"].astype(str).str.casefold().str.contains(term, regex=False)
            )
            result = result[mask]
    return result.copy()


def summarize_dimension(frame: pd.DataFrame, dimension: str) -> list[dict[str, Any]]:
    if dimension not in ANALYTIC_DIMENSIONS:
        raise ValueError(f"Unsupported dimension '{dimension}'.")
    source_column = ANALYTIC_DIMENSIONS[dimension]
    working = _with_derived_bands(frame) if dimension in {"AgeBand", "TenureBand"} else frame
    grouped = working.groupby(source_column, dropna=False, observed=False)["Attrition"]
    rows = []
    for value, series in grouped:
        total = int(series.size)
        yes = int((series == "Yes").sum())
        no = total - yes
        rows.append({
            "group": str(value),
            "employees": total,
            "attrition_yes": yes,
            "attrition_no": no,
            "attrition_rate": round(100 * yes / total, 2) if total else 0.0,
        })
    if dimension not in {"AgeBand", "TenureBand"}:
        rows.sort(key=lambda row: (-row["attrition_rate"], row["group"]))
    return rows


def get_dashboard_summary(frame: pd.DataFrame) -> dict[str, Any]:
    total = len(frame)
    attrition_yes = int((frame["Attrition"] == "Yes").sum())
    by_department = summarize_dimension(frame, "Department")
    by_overtime = summarize_dimension(frame, "OverTime")
    by_travel = summarize_dimension(frame, "BusinessTravel")
    return {
        "headcount": total,
        "attrition_count": attrition_yes,
        "retained_count": total - attrition_yes,
        "attrition_rate": round(100 * attrition_yes / total, 2) if total else 0,
        "average_age": round(float(frame["Age"].mean()), 1),
        "average_tenure": round(float(frame["YearsAtCompany"].mean()), 1),
        "average_monthly_income": round(float(frame["MonthlyIncome"].mean()), 0),
        "departments": int(frame["Department"].nunique()),
        "by_department": by_department,
        "by_overtime": by_overtime,
        "by_business_travel": by_travel,
        "data_quality": {
            "missing_cells": int(frame.isna().sum().sum()),
            "duplicate_rows": int(frame.duplicated().sum()),
            "unique_employee_numbers": int(frame["EmployeeNumber"].nunique()),
        },
    }


def get_fairness_summary(frame: pd.DataFrame) -> dict[str, Any]:
    """Aggregate-only subgroup metrics. Sensitive fields never enter the model."""
    return {
        column: summarize_dimension(frame, column)
        for column in SENSITIVE_COLUMNS
    }


def get_filter_options(frame: pd.DataFrame) -> dict[str, list[str]]:
    return {
        "departments": sorted(frame["Department"].astype(str).unique().tolist()),
        "job_roles": sorted(frame["JobRole"].astype(str).unique().tolist()),
        "overtime": sorted(frame["OverTime"].astype(str).unique().tolist()),
        "attrition": ["No", "Yes"],
        "business_travel": sorted(frame["BusinessTravel"].astype(str).unique().tolist()),
    }


def get_recommendations(frame: pd.DataFrame) -> list[dict[str, Any]]:
    overall = float((frame["Attrition"] == "Yes").mean() * 100)
    recommendations: list[dict[str, Any]] = []

    # Workload/recovery signal from the observed overtime split.
    overtime = {row["group"]: row for row in summarize_dimension(frame, "OverTime")}
    yes = overtime.get("Yes")
    no = overtime.get("No")
    if yes and no and yes["employees"] >= 30 and yes["attrition_rate"] > no["attrition_rate"]:
        gap = round(yes["attrition_rate"] - no["attrition_rate"], 1)
        recommendations.append({
            "id": "overtime-recovery",
            "priority": "High",
            "title": "Review overtime load and recovery time",
            "summary": "Employees recorded as working overtime show a materially higher historical attrition rate.",
            "evidence": f"OverTime = Yes: {yes['attrition_rate']:.1f}% ({yes['attrition_yes']}/{yes['employees']}); No: {no['attrition_rate']:.1f}% ({no['attrition_yes']}/{no['employees']}); gap {gap:.1f} percentage points.",
            "action": "Review sustained overtime by team, check workload capacity and rota recovery, then validate the causes in confidential stay conversations.",
            "source": "OverTime",
            "sample_size": yes["employees"] + no["employees"],
        })

    # Target departments with enough observations and above the overall rate.
    elevated_departments = [
        row for row in summarize_dimension(frame, "Department")
        if row["employees"] >= 40 and row["attrition_rate"] > overall + 1.0
    ]
    for row in elevated_departments[:2]:
        recommendations.append({
            "id": "department-" + row["group"].lower().replace(" ", "-").replace("&", "and"),
            "priority": "Medium",
            "title": f"Run a focused retention review in {row['group']}",
            "summary": "This department is above the dataset-wide attrition rate; use listening and workflow review before selecting interventions.",
            "evidence": f"{row['attrition_rate']:.1f}% attrition ({row['attrition_yes']}/{row['employees']}) versus {overall:.1f}% overall.",
            "action": "Ask managers and employees about role clarity, workload, progression and local support; agree on one measurable follow-up action.",
            "source": "Department",
            "sample_size": row["employees"],
        })

    # Roles are ranked only when the group is large enough to be interpretable.
    elevated_roles = [
        row for row in summarize_dimension(frame, "JobRole")
        if row["employees"] >= 30 and row["attrition_rate"] > overall + 2.0
    ]
    for row in elevated_roles[:2]:
        recommendations.append({
            "id": "role-" + row["group"].lower().replace(" ", "-"),
            "priority": "Medium",
            "title": f"Explore role-specific retention factors for {row['group']}s",
            "summary": "The role-level rate is elevated in this historical sample; avoid assuming the role itself causes attrition.",
            "evidence": f"{row['attrition_rate']:.1f}% attrition ({row['attrition_yes']}/{row['employees']}); dataset-wide rate {overall:.1f}%.",
            "action": "Review onboarding, career pathways, schedule predictability and manager support for this role, then test changes with employee feedback.",
            "source": "JobRole",
            "sample_size": row["employees"],
        })

    travel = {row["group"]: row for row in summarize_dimension(frame, "BusinessTravel")}
    frequent = travel.get("Travel_Frequently")
    non_travel = travel.get("Non-Travel")
    if frequent and non_travel and frequent["employees"] >= 30:
        gap = frequent["attrition_rate"] - non_travel["attrition_rate"]
        if gap > 5:
            recommendations.append({
                "id": "travel-support",
                "priority": "Medium",
                "title": "Check support for frequent travellers",
                "summary": "Frequent travel is associated with a higher observed attrition rate in this sample.",
                "evidence": f"Frequent travel: {frequent['attrition_rate']:.1f}% ({frequent['attrition_yes']}/{frequent['employees']}); non-travel: {non_travel['attrition_rate']:.1f}% ({non_travel['attrition_yes']}/{non_travel['employees']}).",
                "action": "Review trip cadence, advance notice, travel recovery and remote alternatives with affected teams.",
                "source": "BusinessTravel",
                "sample_size": frequent["employees"],
            })

    if not recommendations:
        recommendations.append({
            "id": "monitor",
            "priority": "Low",
            "title": "Continue monitoring attrition patterns",
            "summary": "No segment met the minimum evidence thresholds for a targeted recommendation.",
            "evidence": f"Dataset-wide attrition rate: {overall:.1f}% across {len(frame):,} records.",
            "action": "Review the dashboard periodically and validate emerging patterns with employee feedback.",
            "source": "Overall",
            "sample_size": len(frame),
        })

    return recommendations
