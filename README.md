# AttritionIQ — Employee Retention Intelligence Platform

\<p align="center">   \<strong>Turning HR data into meaningful workforce insights.\</strong> \</p>

\<p align="center">   \<a href="[https://attrition-iq-phi.vercel.app/](https://attrition-iq-phi.vercel.app/)">Live Application\</a> •   \<a href="[https://attritioniq-pwox.onrender.com/docs](https://attritioniq-pwox.onrender.com/docs)">API Documentation\</a> •   \<a href="[https://github.com/SohanKumarB/AttritionIQ](https://github.com/SohanKumarB/AttritionIQ)">GitHub Repository\</a> \</p>

---

## Overview

**AttritionIQ** is a full-stack employee retention intelligence platform designed to help organizations explore workforce data, understand historical employee attrition patterns, identify potential attrition risks, and support data-informed HR decisions.

The platform combines interactive HR analytics, machine learning-based attrition prediction, employee exploration, fairness monitoring, and actionable recommendations in a unified dashboard.

It uses the IBM HR Employee Attrition dataset to analyze employee information and generate insights from historical workforce patterns.

## Live Demo

| Resource          | Link                                                                                     |
| ----------------- | ---------------------------------------------------------------------------------------- |
| Live Application  | [https://attrition-iq-phi.vercel.app/](https://attrition-iq-phi.vercel.app/)             |
| Backend API       | [https://attritioniq-pwox.onrender.com](https://attritioniq-pwox.onrender.com)           |
| API Documentation | [https://attritioniq-pwox.onrender.com/docs](https://attritioniq-pwox.onrender.com/docs) |
| GitHub Repository | [https://github.com/SohanKumarB/AttritionIQ](https://github.com/SohanKumarB/AttritionIQ) |

*The application is deployed using Vercel for the frontend and Render for the backend.*

## Key Features

### 1. HR Dashboard

- Workforce overview and employee statistics.
- Historical attrition and retention rates.
- Department-wise workforce distribution.
- Interactive charts and workforce indicators.

### 2. Attrition Analytics

- Attrition analysis by department, job role, overtime, business travel, education field, age, and tenure.
- Identification of workforce patterns and trends.
- Aggregate demographic analysis for fairness monitoring.

### 3. Employee Explorer

- Searchable and filterable employee records.
- Paginated employee data.
- Individual employee details.
- Filtered employee data export.

### 4. Risk Studio

- Machine learning-based attrition risk scoring.
- Score employees selected from the dataset.
- Submit custom employee profiles for prediction.
- Distinguish between training-set and holdout-set records.

### 5. HR Recommendations

- Rule-based recommendations based on observed workforce patterns.
- Department and employee-group insights.
- Suggested follow-up actions for HR review.

### 6. Model Evaluation

- Cross-validation and holdout evaluation metrics.
- Confusion matrix.
- Feature permutation importance.
- Aggregate subgroup fairness checks.

### 7. Reports and Exports

- Employee CSV export.
- Analytics summary download.
- Model evaluation report download.

## Technology Stack

| Layer             | Technologies               |
| ----------------- | -------------------------- |
| Frontend          | React.js, Vite, JavaScript |
| Backend           | Python, FastAPI            |
| Data Processing   | Pandas, NumPy              |
| Machine Learning  | Scikit-learn               |
| Model Persistence | Joblib                     |
| Visualization     | Plotly                     |
| API               | REST API                   |
| Frontend Hosting  | Vercel                     |
| Backend Hosting   | Render                     |
| Version Control   | Git and GitHub             |

## System Architecture

```text
                 USER
                   |
                   v
          React + Vite Frontend
             (Vercel)
                   |
                   | REST API Requests
                   v
             FastAPI Backend
               (Render)
                   |
          +--------+--------+
          |        |        |
          v        v        v
        Data    ML Model  Analytics
       Processing Inference & Reports
          |        |        |
          +--------+--------+
                   |
                   v
          Workforce Insights
          Predictions & Reports
```

## Machine Learning Approach

AttritionIQ uses a machine learning pipeline to estimate employee attrition risk based on historical workforce data.

The current selected model is **Balanced Logistic Regression**.

The modeling workflow includes:

1. Dataset validation and preprocessing.
2. Categorical feature encoding.
3. Numerical feature scaling.
4. Stratified train-test splitting.
5. Stratified 5-fold cross-validation for model selection.
6. Decision threshold selection using out-of-fold training predictions.
7. Holdout evaluation.
8. Model persistence and inference through the FastAPI backend.

The model evaluation includes ROC-AUC, PR-AUC, precision, recall, F1-score, balanced accuracy, and other relevant metrics.

## Data and Responsible AI

This project is intended for workforce analytics and decision support.

- The dataset is validated for missing values, duplicate records, and employee identifier uniqueness.
- Gender and MaritalStatus are excluded from individual attrition scoring.
- Demographic attributes are used only for aggregate analytics and fairness monitoring.
- EmployeeNumber and constant columns are excluded from predictive features.
- No synthetic employee records are created.
- Historical attrition patterns and model scores represent associations, not causal explanations.

**Important:** Predictions are estimates, not facts about an employee. They should not be used as the sole basis for hiring, firing, promotion, or other employment decisions.

## Project Structure

```text
AttritionIQ/
│
├── backend/
│   ├── app/
│   │   ├── ml/
│   │   │   ├── train.py
│   │   │   └── inference.py
│   │   ├── main.py
│   │   ├── config.py
│   │   └── data.py
│   │
│   ├── artifacts/
│   ├── data/
│   │   └── raw/
│   ├── requirements.txt
│   └── start.py
│
├── frontend/
│   ├── src/
│   ├── public/
│   ├── package.json
│   ├── vite.config.js
│   └── vercel.json
│
├── .gitignore
└── README.md
```

## Run Locally

### Prerequisites

- Python 3.10 or later.
- Node.js 20 or later.
- npm.
- Git.

### 1. Clone the Repository

```bash
git clone https://github.com/SohanKumarB/AttritionIQ.git
cd AttritionIQ
```

### 2. Set Up the Backend

```bash
cd backend

python -m venv .venv
```

Activate the virtual environment.

**Windows PowerShell:**

```powershell
.venv\Scripts\Activate.ps1
```

**macOS / Linux:**

```bash
source .venv/bin/activate
```

Install dependencies:

```bash
pip install -r requirements.txt
```

### 3. Add the Dataset

The IBM HR Employee Attrition CSV is not committed to this repository.

Place the dataset at:

```text
backend/data/raw/WA_Fn-UseC_-HR-Employee-Attrition.csv
```

Alternatively, configure the `ATTRITIONIQ_DATASET` environment variable to point to your dataset file.

### 4. Train the Machine Learning Model

From the `backend` directory:

```bash
python -m app.ml.train
```

This generates the model and evaluation artifacts:

```text
backend/artifacts/
├── attrition_model.joblib
└── evaluation.json
```

### 5. Start the Backend Server

```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Backend API:

```text
http://localhost:8000
```

API documentation:

```text
http://localhost:8000/docs
```

### 6. Set Up the Frontend

Open a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open the local frontend:

```text
http://localhost:5173
```

The frontend uses the Vite development proxy to communicate with the backend.

## Deployment

AttritionIQ is deployed using:

- **Frontend:** Vercel
- **Backend:** Render
- **API Communication:** Vercel rewrites proxy API requests to the Render backend.

Live application:

[https://attrition-iq-phi.vercel.app/](https://attrition-iq-phi.vercel.app/)

## Project Goals

- Make workforce data easier to understand.
- Identify historical employee attrition patterns.
- Explore machine learning for employee retention analysis.
- Provide transparent analytics and model evaluation.
- Encourage responsible, data-informed HR decisions.

## Future Improvements

- More advanced machine learning models and comparison.
- Improved explainability of individual predictions.
- Additional workforce analytics.
- Enhanced dashboard performance and accessibility.
- Expanded fairness evaluation and monitoring.

## Author

**Sohan Kumar B.**

Computer Science and Engineering
MVJ College of Engineering, Bengaluru, India

- GitHub: [https://github.com/SohanKumarB](https://github.com/SohanKumarB)
- LinkedIn: [https://www.linkedin.com/in/sohan-kumar-b-b29873358](https://www.linkedin.com/in/sohan-kumar-b-b29873358)

---

\<p align="center">   \<strong>AttritionIQ — Understand Workforce Trends. Support Better Decisions.\</strong> \</p>
