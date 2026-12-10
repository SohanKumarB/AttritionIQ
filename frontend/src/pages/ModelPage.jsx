import { useEffect, useState } from 'react';
import { Activity, BrainCircuit, Gauge, ShieldCheck, Target, TrendingUp } from 'lucide-react';
import { api } from '../api/client.js';
import Chart from '../components/Chart.jsx';
import { ErrorNotice, Loading, PageHeading, Panel, Pill, StatCard, formatNumber, formatPct } from '../components/Common.jsx';

function FairnessMetricTable({ metrics }) {
  if (!metrics) return null;
  return (
    <div className="fairness-metrics-grid">
      {Object.entries(metrics).map(([dimension, rows]) => (
        <div className="fairness-metric-block" key={dimension}>
          <div className="fairness-metric-heading"><strong>{dimension}</strong><Pill tone="purple">Audit only</Pill></div>
          <div className="table-scroll">
            <table className="compact-table model-fairness-table">
              <thead><tr><th>Group</th><th>n</th><th>Actual attrition</th><th>Flag rate</th><th>Recall</th><th>FPR</th></tr></thead>
              <tbody>{rows.map((row) => (
                <tr key={row.group}>
                  <td>{row.group}</td><td>{formatNumber(row.employees)}</td>
                  <td>{formatPct(row.actual_attrition_rate)}</td><td>{formatPct(row.flag_rate)}</td>
                  <td>{row.recall == null ? '—' : formatPct(row.recall * 100)}</td>
                  <td>{row.false_positive_rate == null ? '—' : formatPct(row.false_positive_rate * 100)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ModelPage() {
  const [metrics, setMetrics] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try { setMetrics(await api.modelMetrics()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  if (loading && !metrics) return <><PageHeading eyebrow="MODEL GOVERNANCE" title="Model evaluation" subtitle="Transparent, held-out model performance from the actual dataset." /><Loading label="Loading saved model evaluation…" /></>;

  if (!metrics) return <><PageHeading eyebrow="MODEL GOVERNANCE" title="Model evaluation" subtitle="Transparent, held-out model performance from the actual dataset." /><ErrorNotice error={error} onRetry={load} /></>;

  const test = metrics.test;
  const cm = test.confusion_matrix;
  const topFeatures = [...(metrics.feature_importance || [])].slice(0, 10).reverse();
  const candidates = metrics.candidate_scores || [];

  return (
    <>
      <PageHeading
        eyebrow="MODEL GOVERNANCE"
        title="Model evaluation"
        subtitle="Honest held-out metrics, threshold policy and aggregate fairness checks. No performance values are hardcoded."
        actions={<div className="model-status-chip"><span className="live-pip" /> {metrics.model_name}</div>}
      />
      <ErrorNotice error={error} onRetry={load} />
      <div className="model-eval-banner"><ShieldCheck size={17} /><span>Stratified 80/20 holdout · model selection by 5-fold average precision on training data · threshold chosen from out-of-fold training predictions.</span></div>

      <div className="stat-grid model-stat-grid">
        <StatCard label="PR-AUC · holdout" value={formatPct(test.pr_auc * 100)} note="Average precision" icon={Target} tone="mint" />
        <StatCard label="ROC-AUC · holdout" value={formatPct(test.roc_auc * 100)} note="Ranking discrimination" icon={Activity} tone="blue" />
        <StatCard label="Recall · attrition" value={formatPct(test.recall * 100)} note={`${cm.true_positive} of ${cm.true_positive + cm.false_negative} positives flagged`} icon={TrendingUp} tone="coral" />
        <StatCard label="Precision · attrition" value={formatPct(test.precision * 100)} note="Share of flagged records labeled Yes" icon={Gauge} tone="purple" />
      </div>

      <div className="model-grid-top">
        <Panel title="Holdout classification" subtitle={`Selected threshold ${formatPct(metrics.threshold * 100)} · F1-maximizing on out-of-fold training predictions`} className="confusion-panel">
          <div className="confusion-matrix-wrap">
            <div className="confusion-axis-caption">ACTUAL</div>
            <div className="confusion-body">
              <div className="confusion-y-label">PREDICTED</div>
              <div className="confusion-table">
                <div className="confusion-header"><span /> <span>No</span><span>Yes</span></div>
                <div className="confusion-row"><strong>No</strong><div className="cm-cell cm-tn"><b>{cm.true_negative}</b><small>True negative</small></div><div className="cm-cell cm-fp"><b>{cm.false_positive}</b><small>False positive</small></div></div>
                <div className="confusion-row"><strong>Yes</strong><div className="cm-cell cm-fn"><b>{cm.false_negative}</b><small>False negative</small></div><div className="cm-cell cm-tp"><b>{cm.true_positive}</b><small>True positive</small></div></div>
              </div>
            </div>
            <div className="confusion-footnote">Holdout size: {formatNumber(metrics.test_rows)} · Attrition positives: {formatNumber(metrics.test_attrition_yes)}</div>
          </div>
        </Panel>

        <Panel title="Candidate selection" subtitle="Mean 5-fold cross-validated average precision on training split." className="candidate-panel">
          <Chart
            height={250}
            data={[{
              type: 'bar',
              orientation: 'h',
              y: [...candidates].reverse().map((item) => item.name),
              x: [...candidates].reverse().map((item) => item.mean_average_precision),
              error_x: { type: 'data', array: [...candidates].reverse().map((item) => item.std_average_precision), visible: true, color: '#93a1b5' },
              text: [...candidates].reverse().map((item) => Number(item.mean_average_precision).toFixed(3)),
              textposition: 'outside',
              cliponaxis: false,
              marker: { color: [...candidates].reverse().map((item) => item.name === metrics.model_name ? '#18aa91' : '#abc3d8') },
              hovertemplate: '%{y}<br>Mean AP %{x:.3f}<extra></extra>',
            }]}
            layout={{ margin: { l: 185, r: 50, t: 12, b: 32 }, xaxis: { range: [0, 1], tickformat: '.0%', gridcolor: '#edf1f6' }, yaxis: { showgrid: false, automargin: true }, showlegend: false }}
          />
          <div className="selected-model-note"><span className="legend-dot mint-dot" />Selected: <strong>{metrics.model_name}</strong></div>
        </Panel>
      </div>

      <div className="model-grid-bottom">
        <Panel title="Top permutation importance" subtitle="Average precision change when each held-out feature is shuffled; descriptive, not causal." className="chart-panel importance-panel">
          {topFeatures.length ? <Chart
            height={350}
            data={[{
              type: 'bar',
              orientation: 'h',
              y: topFeatures.map((item) => item.feature.replace(/([a-z])([A-Z])/g, '$1 $2')),
              x: topFeatures.map((item) => item.importance),
              marker: { color: topFeatures.map((item) => item.importance >= 0 ? '#18aa91' : '#ef7a68') },
              text: topFeatures.map((item) => Number(item.importance).toFixed(3)),
              textposition: 'outside',
              cliponaxis: false,
              hovertemplate: '%{y}<br>Importance %{x:.4f}<extra></extra>',
            }]}
            layout={{ margin: { l: 190, r: 44, t: 12, b: 40 }, xaxis: { zeroline: true, zerolinecolor: '#cad3df', gridcolor: '#edf1f6' }, yaxis: { showgrid: false, automargin: true }, showlegend: false }}
          /> : <div className="small-data-note">Permutation importance was not available.</div>}
        </Panel>

        <Panel title="Evaluation context" subtitle="Training and holdout design." className="evaluation-context-panel">
          <div className="evaluation-context-list">
            <div><span>Selected estimator</span><strong>{metrics.model_name}</strong></div>
            <div><span>Training records</span><strong>{formatNumber(metrics.train_rows)} <small>({metrics.train_attrition_yes} attrition Yes)</small></strong></div>
            <div><span>Holdout records</span><strong>{formatNumber(metrics.test_rows)} <small>({metrics.test_attrition_yes} attrition Yes)</small></strong></div>
            <div><span>Input features</span><strong>{metrics.feature_count} <small>after exclusions</small></strong></div>
            <div><span>Balanced accuracy</span><strong>{formatPct(test.balanced_accuracy * 100)}</strong></div>
            <div><span>Brier score</span><strong>{Number(test.brier_score).toFixed(3)} <small>lower is better</small></strong></div>
            <div><span>Majority baseline accuracy</span><strong>{formatPct(metrics.majority_class_baseline.accuracy * 100)}</strong></div>
          </div>
          <div className="evaluation-note"><BrainCircuit size={16} /><span>Threshold tuned on training-only out-of-fold predictions. No test-set threshold tuning.</span></div>
          <div className="small-data-note">A random split from a static {formatNumber(metrics.data_rows)}-row dataset measures within-sample generalization, not future workforce performance.</div>
        </Panel>
      </div>

      <Panel title="Aggregate fairness audit" subtitle="Gender and marital status are excluded from individual scoring and retained only for aggregate test-set checks." className="fairness-audit-panel">
        <FairnessMetricTable metrics={metrics.fairness_test_metrics} />
        <div className="small-data-note">Group counts are small for some categories. Review recall/false-positive gaps with caution; this is a screening diagnostic, not a compliance certification.</div>
      </Panel>
    </>
  );
}
