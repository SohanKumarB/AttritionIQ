async function request(path, options = {}) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json')
    ? await response.json()
    : await response.text();
  if (!response.ok) {
    const detail = typeof payload === 'object' ? payload?.detail : payload;
    throw new Error(detail || `Request failed (${response.status})`);
  }
  return payload;
}

function withQuery(path, params = {}) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') query.set(key, String(value));
  });
  const serialized = query.toString();
  return serialized ? `${path}?${serialized}` : path;
}

export const api = {
  health: () => request('/health'),
  dashboard: () => request('/dashboard/summary'),
  filters: () => request('/analytics/filters'),
  analytics: (dimension, filters = {}) =>
    request(withQuery('/analytics/attrition', { dimension, ...filters })),
  fairness: () => request('/analytics/fairness'),
  employees: (params = {}) => request(withQuery('/employees', params)),
  employee: (employeeNumber) => request(`/employees/${encodeURIComponent(employeeNumber)}`),
  schema: () => request('/model/schema'),
  modelMetrics: () => request('/model/metrics'),
  predict: (body) => request('/predict', { method: 'POST', body: JSON.stringify(body) }),
  recommendations: () => request('/recommendations'),
};

export function reportUrl(path, params = {}) {
  return withQuery(`/api/reports/${path}`, params);
}

export async function downloadReport(path, filename, params = {}) {
  const response = await fetch(reportUrl(path, params));
  if (!response.ok) {
    const contentType = response.headers.get('content-type') || '';
    const body = contentType.includes('application/json') ? await response.json() : await response.text();
    throw new Error(typeof body === 'object' ? body?.detail : body || 'Download failed');
  }
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1200);
}
