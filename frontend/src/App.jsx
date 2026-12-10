import { useCallback, useEffect, useState } from 'react';
import {
  Activity, BarChart3, Bell, BrainCircuit, CircleHelp, FileDown,
  LayoutDashboard, Lightbulb, Menu, Search, ShieldCheck, UsersRound, X,
} from 'lucide-react';
import { api } from './api/client.js';
import DashboardPage from './pages/DashboardPage.jsx';
import AnalyticsPage from './pages/AnalyticsPage.jsx';
import EmployeesPage from './pages/EmployeesPage.jsx';
import PredictionPage from './pages/PredictionPage.jsx';
import RecommendationsPage from './pages/RecommendationsPage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import ModelPage from './pages/ModelPage.jsx';

const navigation = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard, section: 'Workspace' },
  { id: 'analytics', label: 'Attrition analytics', icon: BarChart3 },
  { id: 'employees', label: 'Employee explorer', icon: UsersRound },
  { id: 'prediction', label: 'Risk studio', icon: BrainCircuit },
  { id: 'recommendations', label: 'HR recommendations', icon: Lightbulb, section: 'Insights' },
  { id: 'model', label: 'Model evaluation', icon: ShieldCheck },
  { id: 'reports', label: 'Reports & export', icon: FileDown },
];
const titles = Object.fromEntries(navigation.map((item) => [item.id, item.label]));

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [employeeSearch, setEmployeeSearch] = useState('');
  const [prefillEmployeeId, setPrefillEmployeeId] = useState('');
  const [helpOpen, setHelpOpen] = useState(false);
  const [notice, setNotice] = useState('');
  const clearEmployeeSearch = useCallback(() => setEmployeeSearch(''), []);
  const clearPrefillEmployeeId = useCallback(() => setPrefillEmployeeId(''), []);

  useEffect(() => {
    api.health().then(setHealth).catch((error) => setHealthError(error.message));
  }, []);

  function navigate(page) {
    setActivePage(page);
    setSidebarOpen(false);
  }

  function onSearchSubmit(event) {
    event.preventDefault();
    setEmployeeSearch(globalSearch.trim());
    setActivePage('employees');
    setSidebarOpen(false);
  }

  function scoreEmployee(employeeNumber) {
    setPrefillEmployeeId(String(employeeNumber));
    setActivePage('prediction');
    setSidebarOpen(false);
  }

  let content;
  if (activePage === 'overview') content = <DashboardPage onNavigate={navigate} />;
  else if (activePage === 'analytics') content = <AnalyticsPage />;
  else if (activePage === 'employees') {
    content = <EmployeesPage initialSearch={employeeSearch} onSearchConsumed={clearEmployeeSearch} onScore={scoreEmployee} />;
  } else if (activePage === 'prediction') {
    content = <PredictionPage initialEmployeeId={prefillEmployeeId} onInitialEmployeeConsumed={clearPrefillEmployeeId} />;
  } else if (activePage === 'recommendations') content = <RecommendationsPage />;
  else if (activePage === 'model') content = <ModelPage />;
  else content = <ReportsPage />;

  return (
    <div className="app-shell">
      <div className={`sidebar-backdrop ${sidebarOpen ? 'visible' : ''}`} onClick={() => setSidebarOpen(false)} />
      <aside className={`sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark"><Activity size={21} strokeWidth={2.5} /></div>
          <div className="brand-name">Attrition<span>IQ</span><small>PEOPLE INTELLIGENCE</small></div>
          <button className="mobile-close icon-button" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={19} /></button>
        </div>

        <div className="workspace-select">
          <div className="workspace-avatar">D</div>
          <div><strong>Datathon workspace</strong><small>AttritionIQ project</small></div>
          <span className="workspace-chevron">⌄</span>
        </div>

        <nav className="primary-nav" aria-label="Main navigation">
          {navigation.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.id}>
                {item.section && <div className="nav-section-label">{item.section}</div>}
                <button className={`nav-link ${activePage === item.id ? 'active' : ''}`} onClick={() => navigate(item.id)}>
                  <Icon size={18} strokeWidth={1.8} />
                  <span>{item.label}</span>
                  {item.id === 'prediction' && <span className="nav-new">LIVE</span>}
                </button>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="data-status-card">
            <div className={`status-dot ${health?.data_loaded ? 'online' : ''}`} />
            <div><strong>{health?.data_loaded ? 'Dataset connected' : 'Checking dataset'}</strong><span>{health?.data_rows ? `${health.data_rows.toLocaleString()} employee records` : 'CSV data source'}</span></div>
          </div>
          <button className="nav-link help-link" onClick={() => setHelpOpen(true)}><CircleHelp size={18} /><span>Help & documentation</span></button>
          <div className="sidebar-profile">
            <div className="profile-avatar">HR</div>
            <div><strong>HR Analyst</strong><small>Workspace admin</small></div>
            <span className="profile-more">···</span>
          </div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <button className="mobile-menu icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="crumbs"><span>People intelligence</span><span className="crumb-divider">/</span><strong>{titles[activePage]}</strong></div>
          <div className="topbar-right">
            <form className="global-search" onSubmit={onSearchSubmit}>
              <Search size={16} />
              <input value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search employee, role…" aria-label="Search employees" />
              <kbd>↵</kbd>
            </form>
            <span className="topbar-divider" />
            <div className={`api-indicator ${health?.status === 'ok' ? 'connected' : ''}`} title={healthError || 'API status'}><span />{health?.status === 'ok' ? 'Live data' : 'Connecting'}</div>
            <button className="icon-button notification-button" aria-label="Notifications" title="Notifications" onClick={() => { setNotice('You are all caught up — no new notifications.'); window.setTimeout(() => setNotice(''), 2600); }}><Bell size={18} /></button>
            <div className="topbar-avatar">HR</div>
          </div>
        </header>
        <main className="main-content">
          {healthError && <div className="global-error">API connection issue: {healthError}. Start the FastAPI backend and refresh.</div>}
          {content}
          <footer className="app-footer"><span>AttritionIQ <b>·</b> decision support, not a substitute for employee conversations</span><span>IBM HR snapshot <b>·</b> {health?.data_rows ? health.data_rows.toLocaleString() : '—'} records</span></footer>
        </main>
      </div>
      {notice && <div className="toast-notice" role="status">{notice}</div>}
      {helpOpen && (
        <div className="modal-scrim" onClick={(event) => { if (event.target === event.currentTarget) setHelpOpen(false); }}>
          <section className="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
            <div className="help-modal-heading"><div><span className="eyebrow">ATTRITIONIQ GUIDE</span><h2 id="help-title">A quick tour of the workspace</h2></div><button className="icon-button" onClick={() => setHelpOpen(false)} aria-label="Close help"><X size={19} /></button></div>
            <p>Every chart and table is calculated from the uploaded IBM HR Employee Attrition CSV. The application does not generate employee records.</p>
            <div className="help-guide-list">
              <div><b>01</b><span><strong>Explore patterns</strong><small>Use Attrition analytics for department, role, tenure and aggregate fairness views.</small></span></div>
              <div><b>02</b><span><strong>Review a profile</strong><small>Risk Studio uses a trained model; the attrition label, ID, constants, gender and marital status are excluded.</small></span></div>
              <div><b>03</b><span><strong>Interpret with care</strong><small>Model scores are support signals, not causal findings or employment decisions.</small></span></div>
            </div>
            <div className="help-modal-actions"><button className="button button-secondary" onClick={() => { setHelpOpen(false); navigate('model'); }}>View model evaluation</button><button className="button button-primary" onClick={() => { setHelpOpen(false); navigate('reports'); }}>Open reports</button></div>
          </section>
        </div>
      )}
    </div>
  );
}
