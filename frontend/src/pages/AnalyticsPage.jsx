import { useEffect, useState } from 'react';
import { BarChart3, Filter, ShieldCheck } from 'lucide-react';
import { api } from '../api/client.js';
import Chart from '../components/Chart.jsx';
import { EmptyState, ErrorNotice, Loading, PageHeading, Panel, Pill, SelectField, formatNumber, formatPct } from '../components/Common.jsx';

const DIMENSIONS = [
  { value: 'Department', label: 'Department' },
  { value: 'JobRole', label: 'Job role' },
  { value: 'OverTime', label: 'Overtime' },
  { value: 'BusinessTravel', label: 'Business travel' },
  { value: 'EducationField', label: 'Education field' },
  { value: 'TenureBand', label: 'Tenure at company' },
  { value: 'AgeBand', label: 'Age band' },
];

function FairnessTable({ title, rows }) {
  return (
    <div className="fairness-table-wrap">
      <div className="fairness-table-title"><strong>{title}</strong><Pill tone="purple">Aggregate only</Pill></div>
      <table className="compact-table">
        <thead><tr><th>Group</th><th>Employees</th><th>Attrition rate</th></tr></thead>
        <tbody>{rows?.map((row) => (
          <tr key={row.group}><td>{row.group}</td><td>{formatNumber(row.employees)}</td><td><strong>{formatPct(row.attrition_rate)}</strong></td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export default function AnalyticsPage() {
  const [dimension, setDimension] = useState('Department');
  const [department, setDepartment] = useState('');
  const [filters, setFilters] = useState(null);
  const [result, setResult] = useState(null);
  const [tenure, setTenure] = useState(null);
  const [fairness, setFairness] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.filters().then(setFilters).catch((err) => setError(err.message));
    api.fairness().then(setFairness).catch((err) => setError(err.message));
    api.analytics('TenureBand').then(setTenure).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.analytics(dimension, department ? { department } : {})
      .then((data) => { if (active) { setResult(data); setError(''); } })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [dimension, department]);

  const groups = result?.groups || [];
  const barGroups = [...groups].reverse();
  const maxRate = Math.max(20, Math.max(...groups.map((row) => row.attrition_rate), 0) + 6);
  const tenureRows = tenure?.groups || [];

  return (
    <>
      <PageHeading
        eyebrow="DATA EXPLORER"
        title="Attrition analytics"
        subtitle="Compare historical attrition across roles, teams and work patterns. Segment rates are descriptive and not causal."
        actions={<div className="snapshot-chip"><BarChart3 size={15} /> Live aggregates from uploaded CSV</div>}
      />
      <ErrorNotice error={error} />
      <Panel
        title="Break down attrition"
        subtitle="Change the grouping to explore the underlying records."
        action={<div className="filter-inline"><Filter size={15} /><span>{result ? `${formatNumber(result.employees)} records` : '— records'}</span></div>}
        className="analytics-breakdown"
      >
        <div className="analytics-controls">
          <SelectField label="Group by" value={dimension} onChange={setDimension} options={DIMENSIONS} />
          <SelectField label="Department filter" value={department} onChange={setDepartment} options={filters?.departments || []} placeholder="All departments" />
          <div className="filter-note"><span className="live-pip" /> Filters update from the CSV</div>
        </div>
        {loading && !result ? <Loading label="Calculating segment rates…" /> : groups.length ? (
          <div className="analytics-chart-grid">
            <div className="analytics-chart-main">
              <Chart
                height={365}
                data={[{
                  type: 'bar',
                  orientation: 'h',
                  y: barGroups.map((row) => row.group),
                  x: barGroups.map((row) => row.attrition_rate),
                  text: barGroups.map((row) => `${row.attrition_yes} / ${row.employees}`),
                  textposition: 'outside',
                  cliponaxis: false,
                  marker: { color: barGroups.map((row) => row.attrition_rate >= result.overall_attrition_rate ? '#18aa91' : '#a9dcd2') },
                  hovertemplate: '%{y}<br>%{x:.1f}% attrition<br>%{text} employees<extra></extra>',
                }]}
                layout={{
                  margin: { l: 155, r: 56, t: 12, b: 40 },
                  xaxis: { range: [0, maxRate], ticksuffix: '%', gridcolor: '#edf1f6' },
                  yaxis: { showgrid: false, automargin: true },
                  showlegend: false,
                  shapes: [{ type: 'line', x0: result.overall_attrition_rate, x1: result.overall_attrition_rate, y0: 0, y1: 1, yref: 'paper', line: { color: '#ef7a68', width: 1.5, dash: 'dot' } }],
                  annotations: [{ x: result.overall_attrition_rate, y: 1.08, yref: 'paper', text: `Overall ${Number(result.overall_attrition_rate).toFixed(1)}%`, showarrow: false, font: { size: 10, color: '#ef7a68' }, xanchor: 'center' }],
                }}
              />
            </div>
            <div className="segment-table-wrap">
              <div className="segment-table-heading"><span>Segment</span><span>n</span><span>Yes</span><span>Rate</span></div>
              {groups.map((row) => (
                <div className="segment-table-row" key={row.group}>
                  <span title={row.group}>{row.group}</span><span>{formatNumber(row.employees)}</span><span>{formatNumber(row.attrition_yes)}</span><b>{formatPct(row.attrition_rate)}</b>
                </div>
              ))}
            </div>
          </div>
        ) : <EmptyState title="No records in this slice" />}
      </Panel>

      <div className="analytics-lower-grid">
        <Panel title="Attrition by tenure" subtitle="Tenure bands are derived from YearsAtCompany." className="chart-panel">
          {tenureRows.length ? <Chart
            height={260}
            data={[{
              type: 'bar',
              x: tenureRows.map((row) => row.group),
              y: tenureRows.map((row) => row.attrition_rate),
              marker: { color: tenureRows.map((row) => row.attrition_rate > (tenure?.overall_attrition_rate || 0) ? '#18aa91' : '#b5e2d9') },
              text: tenureRows.map((row) => `${row.attrition_yes}/${row.employees}`),
              textposition: 'outside',
              cliponaxis: false,
              hovertemplate: '%{x}<br>%{y:.1f}% attrition<br>%{text} employees<extra></extra>',
            }]}
            layout={{ margin: { l: 42, r: 12, t: 16, b: 68 }, xaxis: { showgrid: false, tickangle: -18 }, yaxis: { ticksuffix: '%', range: [0, Math.max(25, Math.max(...tenureRows.map((row) => row.attrition_rate), 0) + 7)] }, showlegend: false }}
          /> : <Loading />}
          <div className="small-data-note">Counts in the chart hover labels are actual group sizes.</div>
        </Panel>

        <Panel title="Fairness lens" subtitle="Protected attributes are used here for aggregate monitoring only." className="fairness-panel">
          {fairness ? (
            <>
              <div className="fairness-note"><ShieldCheck size={16} /><span>Gender and MaritalStatus are excluded from the individual prediction feature set.</span></div>
              <div className="fairness-tables">
                <FairnessTable title="Gender" rows={fairness.groups.Gender} />
                <FairnessTable title="Marital status" rows={fairness.groups.MaritalStatus} />
              </div>
              <div className="small-data-note">These group rates do not explain cause or imply individual risk. Interpret small groups with care.</div>
            </>
          ) : <Loading label="Loading aggregate fairness view…" />}
        </Panel>
      </div>
    </>
  );
}
