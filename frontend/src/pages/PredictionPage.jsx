import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, RotateCcw, Search, ShieldCheck, Sparkles, UserRoundSearch } from 'lucide-react';
import { api } from '../api/client.js';
import { ErrorNotice, Loading, PageHeading, Panel, Pill, formatNumber, formatPct } from '../components/Common.jsx';

const FIELD_GROUPS = [
  { id: 'personal', title: 'Profile & commute', fields: ['Age', 'BusinessTravel', 'DailyRate', 'DistanceFromHome', 'Education', 'EducationField'] },
  { id: 'role', title: 'Role & rewards', fields: ['Department', 'JobRole', 'JobLevel', 'MonthlyIncome', 'MonthlyRate', 'HourlyRate', 'OverTime', 'PercentSalaryHike', 'PerformanceRating', 'StockOptionLevel'] },
  { id: 'experience', title: 'Career history', fields: ['NumCompaniesWorked', 'TotalWorkingYears', 'YearsAtCompany', 'YearsInCurrentRole', 'YearsSinceLastPromotion', 'YearsWithCurrManager', 'TrainingTimesLastYear'] },
  { id: 'experience-sentiment', title: 'Work experience & satisfaction', fields: ['EnvironmentSatisfaction', 'JobInvolvement', 'JobSatisfaction', 'RelationshipSatisfaction', 'WorkLifeBalance'] },
];

function humanize(name) {
  return name.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^./, (letter) => letter.toUpperCase());
}

function ProfileField({ field, value, onChange }) {
  return (
    <label className="prediction-field">
      <span>{humanize(field.name)}</span>
      {field.type === 'category' ? (
        <select value={value ?? field.default} onChange={(event) => onChange(field.name, event.target.value)}>
          {field.options.map((option) => <option value={option} key={option}>{option.replaceAll('_', ' ')}</option>)}
        </select>
      ) : (
        <input
          type="number"
          min={field.minimum}
          max={field.maximum}
          step={field.step}
          value={value ?? field.default}
          onChange={(event) => onChange(field.name, event.target.value === '' ? '' : Number(event.target.value))}
        />
      )}
    </label>
  );
}

export default function PredictionPage({ initialEmployeeId = '', onInitialEmployeeConsumed }) {
  const [schema, setSchema] = useState(null);
  const [mode, setMode] = useState('employee');
  const [profile, setProfile] = useState({});
  const [employeeQuery, setEmployeeQuery] = useState('');
  const [employees, setEmployees] = useState([]);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [searching, setSearching] = useState(false);
  const [scoring, setScoring] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [schemaLoading, setSchemaLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    api.schema().then((data) => {
      if (!alive) return;
      setSchema(data);
      setProfile(Object.fromEntries(data.fields.map((field) => [field.name, field.default])));
    }).catch((err) => setError(err.message)).finally(() => { if (alive) setSchemaLoading(false); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!initialEmployeeId) return;
    setMode('employee');
    setEmployeeQuery(String(initialEmployeeId));
    setError('');
    api.employees({ search: String(initialEmployeeId), page_size: 10 })
      .then((data) => {
        setEmployees(data.items);
        const exact = data.items.find((employee) => String(employee.EmployeeNumber) === String(initialEmployeeId));
        if (exact) setSelectedEmployee(exact);
      })
      .catch((err) => setError(err.message))
      .finally(() => onInitialEmployeeConsumed?.());
  }, [initialEmployeeId, onInitialEmployeeConsumed]);

  const fieldMap = useMemo(() => new Map((schema?.fields || []).map((field) => [field.name, field])), [schema]);
  const groupedFields = useMemo(() => FIELD_GROUPS.map((group) => ({
    ...group,
    fields: group.fields.map((name) => fieldMap.get(name)).filter(Boolean),
  })).filter((group) => group.fields.length), [fieldMap]);

  async function searchEmployees(event) {
    event?.preventDefault();
    if (!employeeQuery.trim()) {
      setEmployees([]);
      setSelectedEmployee(null);
      return;
    }
    setSearching(true);
    setError('');
    try {
      const data = await api.employees({ search: employeeQuery.trim(), page_size: 10 });
      setEmployees(data.items);
      if (!data.items.length) setSelectedEmployee(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setSearching(false);
    }
  }

  function updateProfile(name, value) {
    setProfile((current) => ({ ...current, [name]: value }));
    setResult(null);
  }

  function resetProfile() {
    if (schema) setProfile(Object.fromEntries(schema.fields.map((field) => [field.name, field.default])));
    setResult(null);
  }

  async function scoreProfile(event) {
    event?.preventDefault();
    setScoring(true);
    setError('');
    setResult(null);
    try {
      const response = mode === 'employee'
        ? await api.predict({ employee_number: selectedEmployee.EmployeeNumber })
        : await api.predict({ features: profile });
      setResult(response);
    } catch (err) {
      setError(err.message);
    } finally {
      setScoring(false);
    }
  }

  if (schemaLoading && !schema) return <Loading label="Loading the prediction feature contract…" />;

  return (
    <>
      <PageHeading
        eyebrow="INDIVIDUAL DECISION SUPPORT"
        title="Risk studio"
        subtitle="Score a real CSV profile or enter a profile using the model’s validated feature schema."
        actions={<div className="model-status-chip"><span className="live-pip" /> Model pipeline ready</div>}
      />
      <ErrorNotice error={error} />

      <div className="risk-layout">
        <div className="risk-input-column">
          <Panel title="Choose a scoring input" subtitle="The model receives 28 features. Gender, marital status, identifiers and the attrition label are excluded." className="risk-input-panel">
            <div className="segmented-control" role="tablist" aria-label="Prediction input type">
              <button className={mode === 'employee' ? 'selected' : ''} onClick={() => { setMode('employee'); setResult(null); }}><UserRoundSearch size={16} />Existing employee</button>
              <button className={mode === 'profile' ? 'selected' : ''} onClick={() => { setMode('profile'); setResult(null); }}><Sparkles size={16} />Enter a profile</button>
            </div>

            {mode === 'employee' ? (
              <div className="employee-score-picker">
                <p className="form-intro">Find an employee in the uploaded dataset. Search by employee number, department or job role.</p>
                <form className="employee-lookup-form" onSubmit={searchEmployees}>
                  <div className="input-with-icon"><Search size={16} /><input value={employeeQuery} onChange={(event) => setEmployeeQuery(event.target.value)} placeholder="e.g. 1 or Sales Executive" aria-label="Find an employee profile" /></div>
                  <button className="button button-dark" type="submit" disabled={searching}>{searching ? 'Searching…' : 'Find'}</button>
                </form>
                {searching && <Loading label="Searching uploaded records…" />}
                {!!employees.length && (
                  <div className="employee-result-list">
                    {employees.map((employee) => (
                      <button key={employee.EmployeeNumber} className={`employee-result ${selectedEmployee?.EmployeeNumber === employee.EmployeeNumber ? 'chosen' : ''}`} onClick={() => { setSelectedEmployee(employee); setResult(null); }}>
                        <span className="employee-initial">{String(employee.EmployeeNumber).slice(-2)}</span>
                        <span className="employee-result-main"><strong>Employee #{employee.EmployeeNumber}</strong><small>{employee.JobRole} · {employee.Department}</small></span>
                        <span className="employee-result-meta">Age {employee.Age}<small>{employee.YearsAtCompany} yrs tenure</small></span>
                        {selectedEmployee?.EmployeeNumber === employee.EmployeeNumber && <CheckCircle2 className="chosen-check" size={17} />}
                      </button>
                    ))}
                  </div>
                )}
                {selectedEmployee && <div className="selected-employee-note"><CheckCircle2 size={15} /> Selected profile #{selectedEmployee.EmployeeNumber} · {selectedEmployee.JobRole}</div>}
                <div className="privacy-note"><ShieldCheck size={16} /><span>Only the profile features enter the model. The employee number is used only to retrieve the CSV row.</span></div>
                <button className="button button-primary full-width" onClick={scoreProfile} disabled={!selectedEmployee || scoring}>
                  {scoring ? 'Scoring profile…' : 'Estimate attrition risk'} <ArrowRight size={16} />
                </button>
              </div>
            ) : (
              <form onSubmit={scoreProfile} className="custom-profile-form">
                <div className="form-data-note"><span className="info-mark">i</span> Fields are prefilled with medians/modes from this CSV. Adjust the values for the profile you want to score.</div>
                {groupedFields.map((group) => (
                  <div className="profile-group" key={group.id}>
                    <div className="profile-group-heading"><strong>{group.title}</strong><span>{group.fields.length} fields</span></div>
                    <div className="profile-fields-grid">
                      {group.fields.map((field) => <ProfileField key={field.name} field={field} value={profile[field.name]} onChange={updateProfile} />)}
                    </div>
                  </div>
                ))}
                <div className="form-actions">
                  <button type="button" className="button button-secondary" onClick={resetProfile}><RotateCcw size={15} />Reset defaults</button>
                  <button type="submit" className="button button-primary" disabled={scoring || !schema?.fields?.length}>{scoring ? 'Scoring…' : 'Estimate attrition risk'} <ArrowRight size={16} /></button>
                </div>
              </form>
            )}
          </Panel>

          <div className="responsible-use-banner"><AlertTriangle size={17} /><span><strong>Use as a prompt for support—not a decision.</strong> This is a small, static historical dataset. Validate signals with employees and review outcomes for fairness.</span></div>
        </div>

        <div className="risk-result-column">
          {result ? (
            <Panel title="Prediction result" subtitle={result.employee_number ? `Model estimate for employee #${result.employee_number}` : 'Model estimate for submitted profile'} className="risk-result-panel">
              <div className="score-summary">
                <div className="score-ring-wrap">
                  <div className="score-ring" style={{ '--score': `${Math.max(0, Math.min(100, result.attrition_probability * 100))}%` }}>
                    <div><strong>{formatPct(result.attrition_probability * 100)}</strong><small>estimated score</small></div>
                  </div>
                </div>
                <Pill tone={result.prediction === 'Yes' ? 'coral' : 'mint'}>{result.risk_status}</Pill>
                <p>Model decision threshold: <strong>{formatPct(result.decision_threshold * 100)}</strong></p>
                {result.scoring_context === 'training_sample' && <div className="score-context-warning"><AlertTriangle size={14} /><span>This CSV record was included in model training. Treat this score as an in-sample illustration, not an out-of-sample estimate.</span></div>}
                {result.scoring_context === 'held_out_sample' && <div className="score-context-note"><ShieldCheck size={14} /><span>This CSV record was held out during training; dataset-wide evaluation is shown separately.</span></div>}
              </div>
              <div className="result-detail-grid">
                <div><span>Predicted class</span><strong>{result.prediction === 'Yes' ? 'Higher risk signal' : 'Below threshold'}</strong></div>
                <div><span>Model</span><strong>{result.model_name}</strong></div>
              </div>
              <div className="result-explanation"><ShieldCheck size={16} /><span>The threshold was selected on out-of-fold training predictions. A score is not a guarantee of future behavior.</span></div>
              <div className="result-next-step"><strong>Suggested next step</strong><p>Use a respectful, confidential conversation to understand the employee’s experience. Do not use this score as the sole basis for an employment decision.</p></div>
            </Panel>
          ) : (
            <div className="risk-empty-state">
              <div className="risk-empty-orbit"><div className="orbit-core"><ShieldCheck size={25} /></div><span /><i /></div>
              <Pill tone="blue">MODEL-ASSISTED REVIEW</Pill>
              <h2>Your estimate will appear here</h2>
              <p>Choose an employee from the real dataset or enter a profile. The model scores only the allowed feature set.</p>
              <div className="risk-empty-foot"><span><i className="legend-dot mint-dot" />Leakage-safe</span><span><i className="legend-dot blue-dot" />Sensitive fields excluded</span></div>
            </div>
          )}
          <Panel title="What goes into the score?" subtitle="The training pipeline uses the same approved feature contract." className="feature-count-panel">
            <div className="feature-count"><strong>{formatNumber(schema?.feature_count || 0)}</strong><span>prediction features</span></div>
            <div className="excluded-feature-list"><span>Excluded from individual scoring</span><div><Pill>Attrition label</Pill><Pill>Employee number</Pill><Pill>Constant fields</Pill><Pill tone="purple">Gender</Pill><Pill tone="purple">Marital status</Pill></div></div>
            <div className="small-data-note">Preprocessing is fitted on training folds and reused for inference.</div>
          </Panel>
        </div>
      </div>
    </>
  );
}
