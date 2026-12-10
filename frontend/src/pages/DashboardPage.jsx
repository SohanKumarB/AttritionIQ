import { useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Clock3, UsersRound, UserRoundX, Zap } from 'lucide-react';
import { api } from '../api/client.js';
import Chart from '../components/Chart.jsx';
import { ErrorNotice, Loading, PageHeading, Panel, Pill, StatCard, formatNumber, formatPct } from '../components/Common.jsx';

const teal = '#18aa91';
const coral = '#ef7a68';

export default function DashboardPage({ onNavigate }) {
  const [summary, setSummary] = useState(null);
  const [recommendations, setRecommendations] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const [overview, recs] = await Promise.all([api.dashboard(), api.recommendations()]);
      setSummary(overview);
      setRecommendations(recs.recommendations || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const departmentRows = summary?.by_department || [];
  const overtimeRows = summary?.by_overtime || [];
  const overtimeYes = overtimeRows.find((row) => row.group === 'Yes');
  const overtimeNo = overtimeRows.find((row) => row.group === 'No');

  return (
    <>
      <PageHeading
        eyebrow="RETENTION INTELLIGENCE"
        title="Workforce overview"
        subtitle="A clear view of the attrition patterns in your uploaded IBM HR snapshot."
          actions={<><span className="snapshot-chip"><span className="live-pip" /> CSV snapshot · {summary ? formatNumber(summary.headcount) : '—'} records</span><button className="button button-primary" onClick={() => onNavigate('analytics')}>Explore analytics <ArrowRight size={16} /></button></>}
      />
      {error && <ErrorNotice error={error} onRetry={load} />}
      {loading && !summary ? <Loading /> : summary && (
        <>
          <div className="stat-grid">
            <StatCard label="Records analyzed" value={formatNumber(summary.headcount)} note="Uploaded employee records" icon={UsersRound} tone="blue" />
            <StatCard label="Historical attrition" value={formatPct(summary.attrition_rate)} note={`${formatNumber(summary.attrition_count)} labeled “Yes”`} icon={UserRoundX} tone="coral" />
            <StatCard label="Average tenure" value={`${Number(summary.average_tenure).toFixed(1)} yrs`} note="Years at company · mean" icon={Clock3} tone="purple" />
            <StatCard label="Departments" value={formatNumber(summary.departments)} note={`Avg. age ${Number(summary.average_age).toFixed(1)} years`} icon={BriefcaseBusiness} tone="mint" />
          </div>

          <div className="dashboard-grid dashboard-top-grid">
            <Panel title="Attrition mix" subtitle="Historical label distribution" className="chart-panel mix-panel">
              <div className="mix-chart-wrap">
                <Chart
                  height={245}
                  data={[{
                    type: 'pie',
                    values: [summary.retained_count, summary.attrition_count],
                    labels: ['No attrition', 'Attrition'],
                    hole: 0.76,
                    sort: false,
                    direction: 'clockwise',
                    marker: { colors: ['#dfe8f1', coral], line: { color: '#fff', width: 4 } },
                    textinfo: 'none',
                    hovertemplate: '%{label}<br>%{value:,} records · %{percent}<extra></extra>',
                  }]}
                  layout={{
                    showlegend: false,
                    margin: { l: 0, r: 0, t: 0, b: 0 },
                    annotations: [{ x: 0.5, y: 0.56, text: `${Number(summary.attrition_rate).toFixed(1)}%`, showarrow: false, font: { size: 25, color: '#172b4d', family: 'Inter, sans-serif' } }, { x: 0.5, y: 0.40, text: 'attrition', showarrow: false, font: { size: 11, color: '#8894a7' } }],
                  }}
                />
                <div className="mix-legend">
                  <div><span className="legend-dot coral-dot" /><span>Attrition <small>{formatNumber(summary.attrition_count)} records</small></span></div>
                  <div><span className="legend-dot neutral-dot" /><span>No attrition <small>{formatNumber(summary.retained_count)} records</small></span></div>
                </div>
              </div>
            </Panel>

            <Panel title="Attrition by department" subtitle="Rate and group size" action={<button className="text-button" onClick={() => onNavigate('analytics')}>View breakdown <ArrowRight size={14} /></button>} className="chart-panel department-panel">
              <Chart
                height={270}
                data={[{
                  type: 'bar',
                  orientation: 'h',
                  y: [...departmentRows].reverse().map((row) => row.group),
                  x: [...departmentRows].reverse().map((row) => row.attrition_rate),
                  text: [...departmentRows].reverse().map((row) => `${row.attrition_yes} / ${row.employees}`),
                  textposition: 'outside',
                  cliponaxis: false,
                  marker: { color: [...departmentRows].reverse().map((row, index) => index === departmentRows.length - 1 ? teal : '#88cfc0') },
                  hovertemplate: '%{y}<br>%{x:.1f}% attrition<br>%{text} employees<extra></extra>',
                }]}
                layout={{
                  margin: { l: 145, r: 50, t: 8, b: 35 },
                  xaxis: { range: [0, Math.max(28, Math.max(...departmentRows.map((row) => row.attrition_rate), 0) + 5)], ticksuffix: '%', gridcolor: '#edf1f6' },
                  yaxis: { showgrid: false, automargin: true },
                  showlegend: false,
                }}
              />
            </Panel>
          </div>

          <div className="dashboard-grid dashboard-bottom-grid">
            <Panel title="Observed signals" subtitle="Descriptive patterns, not causal drivers" className="signals-panel">
              <div className="signal-comparison">
                <div className="signal-icon"><Zap size={18} /></div>
                <div className="signal-copy"><strong>Overtime stands out</strong><span>Historical attrition by recorded overtime status</span></div>
                <div className="signal-values">
                  <div><b className="coral-text">{overtimeYes ? formatPct(overtimeYes.attrition_rate) : '—'}</b><small>Overtime · {overtimeYes ? formatNumber(overtimeYes.employees) : 0}</small></div>
                  <span className="versus">vs</span>
                  <div><b>{overtimeNo ? formatPct(overtimeNo.attrition_rate) : '—'}</b><small>No overtime · {overtimeNo ? formatNumber(overtimeNo.employees) : 0}</small></div>
                </div>
              </div>
              <div className="panel-divider" />
              <div className="signal-footnote">Differences are associations in this static dataset. Validate locally with employee feedback before acting.</div>
            </Panel>

            <Panel title="Priority recommendations" subtitle="Based on observed segment patterns" action={<button className="text-button" onClick={() => onNavigate('recommendations')}>All recommendations <ArrowRight size={14} /></button>} className="recommendation-preview-panel">
              {recommendations.length ? recommendations.slice(0, 3).map((item) => (
                <div className="recommendation-preview" key={item.id}>
                  <span className={`recommendation-bullet ${item.priority === 'High' ? 'bullet-high' : ''}`} />
                  <div><strong>{item.title}</strong><span>{item.evidence}</span></div>
                  <Pill tone={item.priority === 'High' ? 'coral' : 'mint'}>{item.priority}</Pill>
                </div>
              )) : <div className="signal-footnote">No segment has met the evidence threshold for a targeted recommendation.</div>}
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
