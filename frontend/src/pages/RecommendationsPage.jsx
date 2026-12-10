import { useEffect, useState } from 'react';
import { ArrowUpRight, CheckCircle2, Compass, Lightbulb, RefreshCw } from 'lucide-react';
import { api } from '../api/client.js';
import { ErrorNotice, Loading, PageHeading, Panel, Pill, formatNumber } from '../components/Common.jsx';

export default function RecommendationsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    setError('');
    try { setData(await api.recommendations()); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, []);

  return (
    <>
      <PageHeading
        eyebrow="ACTIONABLE INSIGHTS"
        title="HR recommendations"
        subtitle="Practical review prompts derived from observed CSV patterns—not causal conclusions or automated decisions."
        actions={<button className="button button-secondary" onClick={load} disabled={loading}><RefreshCw size={15} />Refresh insights</button>}
      />
      <ErrorNotice error={error} onRetry={load} />
      {loading && !data ? <Loading label="Building recommendations from the dataset…" /> : data && (
        <>
          <div className="recommendation-intro-card">
            <div className="recommendation-intro-icon"><Compass size={22} /></div>
            <div><span>OBSERVATION WINDOW</span><h2>{formatNumber(data.employee_count)} historical employee records · {Number(data.overall_attrition_rate).toFixed(1)}% attrition prevalence</h2><p>Each recommendation includes the supporting segment rate and count. Validate the underlying reasons with employees before deciding on an intervention.</p></div>
            <div className="intro-badge"><Lightbulb size={17} /><span>Evidence-led<br />review prompts</span></div>
          </div>

          <div className="recommendation-grid">
            {(data.recommendations || []).map((item, index) => (
              <article className={`recommendation-card ${item.priority === 'High' ? 'priority-high' : ''}`} key={item.id}>
                <div className="recommendation-card-top"><span className="recommendation-index">{String(index + 1).padStart(2, '0')}</span><Pill tone={item.priority === 'High' ? 'coral' : item.priority === 'Medium' ? 'mint' : 'neutral'}>{item.priority} priority</Pill></div>
                <div className="recommendation-card-title"><div className="recommendation-card-icon"><Lightbulb size={17} /></div><h2>{item.title}</h2></div>
                <p className="recommendation-summary">{item.summary}</p>
                <div className="evidence-box"><span>OBSERVED EVIDENCE</span><strong>{item.evidence}</strong><small>{formatNumber(item.sample_size)} records in the comparison group(s)</small></div>
                <div className="action-box"><CheckCircle2 size={17} /><div><span>Suggested review</span><p>{item.action}</p></div></div>
                <div className="recommendation-source"><span>Data dimension</span><Pill>{item.source}</Pill><span className="source-arrow"><ArrowUpRight size={14} /></span></div>
              </article>
            ))}
          </div>

          <Panel title="How to use these signals" subtitle="Keep the human context in the loop." className="recommendation-guardrail">
            <div className="guardrail-grid">
              <div><span className="guardrail-number">01</span><div><strong>Start with listening</strong><p>Use the segment as a prompt for confidential, voluntary conversations—not a conclusion about any person.</p></div></div>
              <div><span className="guardrail-number">02</span><div><strong>Check the sample size</strong><p>Small groups can produce volatile percentages. The cards show counts alongside rates for context.</p></div></div>
              <div><span className="guardrail-number">03</span><div><strong>Measure before and after</strong><p>Test a proportionate intervention and evaluate it with fresh, appropriately collected data.</p></div></div>
            </div>
            <div className="small-data-note">{data.caveat}</div>
          </Panel>
        </>
      )}
    </>
  );
}
