import { AlertCircle, RotateCw } from 'lucide-react';

export function PageHeading({ eyebrow, title, subtitle, actions }) {
  return (
    <div className="page-heading">
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}

export function Panel({ title, subtitle, action, children, className = '' }) {
  return (
    <section className={`panel ${className}`}>
      {(title || subtitle || action) && (
        <div className="panel-heading">
          <div>
            {title && <h2>{title}</h2>}
            {subtitle && <p>{subtitle}</p>}
          </div>
          {action && <div className="panel-action">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatCard({ label, value, note, icon: Icon, tone = 'mint', small = false }) {
  return (
    <article className={`stat-card ${small ? 'stat-card-small' : ''}`}>
      <div className={`stat-icon ${tone}`}>{Icon && <Icon size={18} strokeWidth={1.8} />}</div>
      <div className="stat-copy">
        <span className="stat-label">{label}</span>
        <strong>{value}</strong>
        {note && <small>{note}</small>}
      </div>
    </article>
  );
}

export function Loading({ label = 'Loading live dataset…' }) {
  return <div className="loading-state"><span className="spinner" />{label}</div>;
}

export function ErrorNotice({ error, onRetry }) {
  if (!error) return null;
  return (
    <div className="error-notice" role="alert">
      <AlertCircle size={18} />
      <span>{error.message || error}</span>
      {onRetry && <button className="icon-button retry-button" onClick={onRetry} aria-label="Retry"><RotateCw size={16} /></button>}
    </div>
  );
}

export function EmptyState({ title = 'No matching records', detail = 'Try changing or clearing your filters.' }) {
  return <div className="empty-state"><div className="empty-mark">—</div><strong>{title}</strong><span>{detail}</span></div>;
}

export function Pill({ children, tone = 'neutral' }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
}

export function SelectField({ label, value, onChange, options, placeholder, disabled = false }) {
  return (
    <label className="field-wrap">
      {label && <span className="field-label">{label}</span>}
      <select value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((option) => {
          const item = typeof option === 'string' ? { value: option, label: option } : option;
          return <option key={item.value} value={item.value}>{item.label}</option>;
        })}
      </select>
    </label>
  );
}

export function formatPct(value, digits = 1) {
  return `${Number(value || 0).toFixed(digits)}%`;
}

export function formatNumber(value) {
  return new Intl.NumberFormat('en-IN').format(Number(value || 0));
}

export function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(Number(value || 0));
}
