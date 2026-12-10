# AttritionIQ — Employee Retention Intelligence Platform

A full-stack Datathon MVP built around the **uploaded IBM HR Employee Attrition CSV**. The dashboard, employee explorer, recommendations, exports and model pipeline all read the supplied dataset; the app does not create demo employee records.

## MVP capabilities

- **HR dashboard:** workforce record count, historical attrition prevalence, tenure summary and live segment charts.
- **Attrition analytics:** breakdowns by department, role, overtime, travel, education field, age band and tenure band; aggregate Gender/MaritalStatus views for fairness monitoring.
- **Employee explorer:** searchable, filterable and paginated real CSV rows, with a filtered CSV export.
- **Risk studio:** score a selected employee from the CSV or submit a feature-only profile form.
- **HR recommendations:** transparent rule-based review prompts with observed rates, group counts and suggested follow-up actions.
- **Model evaluation:** actual cross-validation and holdout metrics, confusion matrix, feature permutation importance and aggregate subgroup checks.
- **Reports:** employee extract, analytics summary and model-evaluation downloads.

## Data and modeling safeguards

- Default dataset path: `backend/data/raw/WA_Fn-UseC_-HR-Employee-Attrition.csv`.
- Backend startup validates the CSV schema, target labels, missing values and unique employee numbers.
- `Attrition` is only the target. `EmployeeNumber` and the constant columns `EmployeeCount`, `Over18`, and `StandardHours` are not predictive features.
- **Gender and MaritalStatus are excluded from individual scoring.** They are used only in aggregate analytics and test-set fairness monitoring.
- The model pipeline handles categorical features with one-hot encoding, scales numeric features and uses class weighting. All preprocessing is fit within the training pipeline; no synthetic employee records are created.
- The training process uses a stratified 80/20 holdout. Model selection uses 5-fold stratified cross-validation on the training split. The decision threshold is selected from out-of-fold training predictions—not the test set.
- When Risk Studio scores an existing CSV row, it identifies whether that record was in the training split or holdout; in-sample scores are explicitly flagged. Custom profiles are scored separately from dataset-row lookup.
- Attrition rates and model scores describe historical associations and are not causal explanations or employment decisions.
- SQLite is not used in this read-only CSV MVP.

## Run locally

Prerequisites: Python 3.10+ and Node.js 20+.

### 1. Backend and model

Open a terminal at the project root:

```bash
cd backend
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
python -m app.ml.train
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Training writes `backend/artifacts/attrition_model.joblib` and `backend/artifacts/evaluation.json`. Keep the backend terminal open. The API docs are available at `http://localhost:8000/docs`.

If the CSV is stored elsewhere, set `ATTRITIONIQ_DATASET` to its path before starting the API and before running training. The included uploaded CSV is already in the default location.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

Open the Vite URL shown in the terminal (normally `http://localhost:5173`). The Vite server proxies relative `/api` requests to FastAPI at `http://127.0.0.1:8000`; browser code does not call a localhost backend directly.

### 3. Tests and production build

After training the model and with Python dependencies installed:

```bash
cd backend
python -m pytest -q
```

Build the frontend bundle:

```bash
cd frontend
npm run build
```

## API outline

- `GET /api/health`
- `GET /api/dashboard/summary`
- `GET /api/analytics/filters`
- `GET /api/analytics/attrition?dimension=Department`
- `GET /api/analytics/fairness`
- `GET /api/employees?page=1&page_size=20&department=Sales`
- `GET /api/employees/{employee_number}`
- `GET /api/model/schema`
- `GET /api/model/metrics`
- `POST /api/predict` — provide exactly one of `employee_number` or `features`
- `GET /api/recommendations`
- `GET /api/reports/employees.csv`
- `GET /api/reports/summary.csv`
- `GET /api/reports/model-metrics.json`

## Project structure

```text
attritioniq/
├── README.md
├── backend/
│   ├── app/
│   │   ├── main.py                 # FastAPI routes
│   │   ├── data.py                 # CSV contract and validation
│   │   ├── services.py             # Analytics, filters, recommendations
│   │   ├── schemas.py              # Request validation
│   │   └── ml/
│   │       ├── features.py         # Leakage/sensitive-field policy
│   │       ├── train.py            # CV, fit, evaluation and artifact export
│   │       └── inference.py        # Validated prediction
│   ├── data/raw/                   # Uploaded source CSV
│   ├── artifacts/                  # Generated model and evaluation JSON
│   ├── tests/test_api.py
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── api/client.js
    │   ├── components/             # Shared UI and Plotly chart wrapper
    │   ├── pages/                  # Dashboard, analytics, explorer, risk, etc.
    │   ├── App.jsx
    │   └── styles.css
    ├── package.json
    └── vite.config.js
```
