import { useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, Download, FileSpreadsheet, FileText, ShieldCheck } from 'lucide-react';
import { api, downloadReport } from '../api/client.js';
import { ErrorNotice, PageHeading, Panel, SelectField, formatNumber, formatPct } from '../components/Common.jsx';

export default function ReportsPage() {
  const [filters, setFilters] = useState(null);
  const [summary, setSummary] = useState(null);
  const [metrics, setMetrics] = useState(null);
  const [department, setDepartment] = useState('');
  const [attrition, setAttrition] = useState('');
  const [overtime, setOvertime] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.filters().then(setFilters).catch((err) => setError(err.message));
    api.dashboard().then(setSummary).catch((err) => setError(err.message));
    api.modelMetrics().then(setMetrics).catch(() => {});
  }, []);

  async function handleDownload(key, path, filename, params = {}) {
    setBusy(key);
    setError('');
    setMessage('');
    try {
      await downloadReport(path, filename, params);
      setMessage(`${filename} is ready.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy('');
    }
  }

  const filteredParams = { department, attrition, overtime };

  return (
    <>
      <PageHeading
        eyebrow="REPORTING & EXPORT"
        title="Reports and downloads"
        subtitle="Export actual employee records, aggregate attrition breakdowns and the saved holdout model evaluation."
        actions={<div className="snapshot-chip"><FileSpreadsheet size={15} /> Source: uploaded CSV</div>}
      />
      <ErrorNotice error={error} />
      {message && <div className="success-notice"><CheckCircle2 size={17} />{message}</div>}

      <div className="report-overview-strip">
        <div><span>Employee records</span><strong>{summary ? formatNumber(summary.headcount) : '—'}</strong><small>From the uploaded dataset</small></div>
        <div><span>Historical attrition</span><strong>{summary ? formatPct(summary.attrition_rate) : '—'}</strong><small>{summary ? formatNumber(summary.attrition_count) : '—'} labeled “Yes”</small></div>
        <div><span>Model evaluation</span><strong>{metrics ? formatPct(metrics.test.pr_auc * 100) : '—'}</strong><small>Holdout PR-AUC</small></div>
      </div>

      <div className="report-grid">
        <Panel title="Employee extract" subtitle="Download a data-backed CSV with the current filter selection." className="report-card">
          <div className="report-card-icon icon-green"><FileSpreadsheet size={21} /></div>
          <div className="report-filter-fields">
            <SelectField label="Department" value={department} onChange={setDepartment} options={filters?.departments || []} placeholder="All departments" />
            <SelectField label="Historical outcome" value={attrition} onChange={setAttrition} options={filters?.attrition || []} placeholder="All outcomes" />
            <SelectField label="Overtime" value={overtime} onChange={setOvertime} options={filters?.overtime || []} placeholder="All" />
          </div>
          <button className="button button-primary full-width" onClick={() => handleDownload('employees', 'employees.csv', 'attritioniq-employee-extract.csv', filteredParams)} disabled={!!busy}>
            <Download size={16} />{busy === 'employees' ? 'Preparing extract…' : 'Download employee CSV'}
          </button>
          <div className="report-small-note"><ShieldCheck size={14} />Export omits Gender and MaritalStatus.</div>
        </Panel>

        <Panel title="Analytics summary" subtitle="Group-level counts and rates across key dimensions." className="report-card">
          <div className="report-card-icon icon-blue"><BarChart3 size={21} /></div>
          <div className="report-preview-list">
            <div><span>Department, role & tenure</span><b>Attrition rates + counts</b></div>
            <div><span>Overtime & travel patterns</span><b>Historical label breakdown</b></div>
            <div><span>Fairness fields</span><b>Available in aggregate analytics</b></div>
          </div>
          <button className="button button-secondary full-width" onClick={() => handleDownload('summary', 'summary.csv', 'attritioniq-analytics-summary.csv')} disabled={!!busy}>
            <Download size={16} />{busy === 'summary' ? 'Preparing summary…' : 'Download analytics CSV'}
          </button>
          <div className="report-small-note"><ShieldCheck size={14} />Contains group-level summaries, not employee-level sensitive attributes.</div>
        </Panel>

        <Panel title="Model evaluation" subtitle="Reproducible split, selection details and holdout results." className="report-card">
          <div className="report-card-icon icon-purple"><FileText size={21} /></div>
          <div className="report-model-summary">
            <span>{metrics?.model_name || 'Model artifact not ready'}</span>
            <strong>{metrics ? `PR-AUC ${formatPct(metrics.test.pr_auc * 100)} · ROC-AUC ${formatPct(metrics.test.roc_auc * 100)}` : 'Run backend training first'}</strong>
            <small>{metrics ? `${metrics.train_rows} train / ${metrics.test_rows} holdout rows · ${metrics.cv_folds}-fold CV` : 'Evaluation JSON will appear after training.'}</small>
          </div>
          <button className="button button-secondary full-width" onClick={() => handleDownload('metrics', 'model-metrics.json', 'attritioniq-model-evaluation.json')} disabled={!!busy || !metrics}>
            <Download size={16} />{busy === 'metrics' ? 'Preparing evaluation…' : 'Download evaluation JSON'}
          </button>
          <div className="report-small-note"><ShieldCheck size={14} />Metrics are computed from this dataset’s held-out test split.</div>
        </Panel>
      </div>

      <Panel title="Data handling notes" subtitle="What each export includes and how the metrics were produced." className="report-notes-panel">
        <div className="report-notes-grid">
          <div><span className="note-icon"><FileSpreadsheet size={16} /></span><div><strong>Employee extract</strong><p>Filtered real rows from the uploaded CSV. EmployeeNumber is included for lookup only and is not a model feature.</p></div></div>
          <div><span className="note-icon"><BarChart3 size={16} /></span><div><strong>Analytics CSV</strong><p>Counts and attrition rates are computed directly from the source records; there are no generated rows.</p></div></div>
          <div><span className="note-icon"><ShieldCheck size={16} /></span><div><strong>Evaluation JSON</strong><p>Includes the stratified holdout metrics, candidate cross-validation results, threshold and aggregate subgroup checks.</p></div></div>
        </div>
      </Panel>
    </>
  );
}
