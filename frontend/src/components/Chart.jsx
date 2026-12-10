import { useEffect, useMemo, useRef } from 'react';
import Plotly from 'plotly.js-basic-dist-min';

const baseLayout = {
  autosize: true,
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: { family: 'Inter, ui-sans-serif, system-ui, sans-serif', color: '#738198', size: 11 },
  margin: { l: 42, r: 18, t: 14, b: 42 },
  xaxis: { zeroline: false, showline: false, gridcolor: '#eef1f6', tickfont: { size: 10 } },
  yaxis: { zeroline: false, showline: false, gridcolor: '#eef1f6', tickfont: { size: 10 } },
  hoverlabel: { bgcolor: '#0d203a', bordercolor: '#0d203a', font: { color: '#fff', size: 12 } },
};

export default function Chart({ data, layout = {}, height = 280, className = '' }) {
  const chartNode = useRef(null);
  const chartLayout = useMemo(() => ({ ...baseLayout, ...layout, height, autosize: true }), [layout, height]);

  useEffect(() => {
    const node = chartNode.current;
    if (!node) return undefined;
    let mounted = true;
    Plotly.react(node, data, chartLayout, {
      responsive: true,
      displayModeBar: false,
      displaylogo: false,
    }).catch((error) => {
      if (mounted) console.error('Plotly chart failed to render:', error);
    });
    return () => {
      mounted = false;
      if (node) Plotly.purge(node);
    };
  }, [data, chartLayout]);

  return <div ref={chartNode} className={`chart-frame ${className}`} style={{ height }} />;
}
