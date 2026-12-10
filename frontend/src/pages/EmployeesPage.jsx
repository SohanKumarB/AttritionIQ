import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, Search, SlidersHorizontal, UserRoundSearch } from 'lucide-react';
import { api, downloadReport } from '../api/client.js';
import { EmptyState, ErrorNotice, Loading, PageHeading, Pill, SelectField, formatNumber } from '../components/Common.jsx';

export default function EmployeesPage({ initialSearch = '', onSearchConsumed, onScore }) {
  const [filters, setFilters] = useState(null);
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(12);
  const [query, setQuery] = useState(initialSearch);
  const [appliedSearch, setAppliedSearch] = useState(initialSearch);
  const [department, setDepartment] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [overtime, setOvertime] = useState('');
  const [attrition, setAttrition] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [downloadBusy, setDownloadBusy] = useState(false);

  useEffect(() => {
    api.filters().then(setFilters).catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (initialSearch) {
      setQuery(initialSearch);
      setAppliedSearch(initialSearch);
      setPage(1);
      onSearchConsumed?.();
    }
  }, [initialSearch, onSearchConsumed]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api.employees({
      page, page_size: pageSize, search: appliedSearch, department,
      job_role: jobRole, overtime, attrition,
    }).then((data) => {
      if (!alive) return;
      setItems(data.items);
      setTotal(data.total);
    }).catch((err) => { if (alive) setError(err.message); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [page, pageSize, appliedSearch, department, jobRole, overtime, attrition]);

  function submitSearch(event) {
    event.preventDefault();
    setAppliedSearch(query.trim());
    setPage(1);
  }

  function clearFilters() {
    setQuery('');
    setAppliedSearch('');
    setDepartment('');
    setJobRole('');
    setOvertime('');
    setAttrition('');
    setPage(1);
  }

  async function exportCurrentView() {
    setDownloadBusy(true);
    setError('');
    try {
      await downloadReport('employees.csv', 'attritioniq-filtered-employees.csv', {
        search: appliedSearch, department, job_role: jobRole, overtime, attrition,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setDownloadBusy(false);
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const activeFilterCount = [department, jobRole, overtime, attrition].filter(Boolean).length + (appliedSearch ? 1 : 0);

  return (
    <>
      <PageHeading
        eyebrow="EMPLOYEE EXPLORER"
        title="Explore the employee snapshot"
        subtitle="Search and filter real records from the uploaded CSV. Past attrition labels are historical outcomes, not current risk scores."
        actions={<button className="button button-secondary" onClick={exportCurrentView} disabled={downloadBusy}><Download size={16} />{downloadBusy ? 'Preparing…' : 'Export view'}</button>}
      />
      <ErrorNotice error={error} />

      <section className="filter-bar panel">
        <form className="employee-search-form" onSubmit={submitSearch}>
          <Search size={17} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search employee number, department or role" aria-label="Search employee records" />
          <button className="button button-dark" type="submit">Search</button>
        </form>
        <div className="employee-filters">
          <SelectField label="Department" value={department} onChange={(value) => { setDepartment(value); setPage(1); }} options={filters?.departments || []} placeholder="All" />
          <SelectField label="Job role" value={jobRole} onChange={(value) => { setJobRole(value); setPage(1); }} options={filters?.job_roles || []} placeholder="All" />
          <SelectField label="Overtime" value={overtime} onChange={(value) => { setOvertime(value); setPage(1); }} options={filters?.overtime || []} placeholder="All" />
          <SelectField label="Historical outcome" value={attrition} onChange={(value) => { setAttrition(value); setPage(1); }} options={filters?.attrition || []} placeholder="All" />
          <button className="clear-filter-button" onClick={clearFilters} disabled={!activeFilterCount}><SlidersHorizontal size={15} /> Clear</button>
        </div>
      </section>

      <div className="table-card panel">
        <div className="table-toolbar">
          <div><strong>{formatNumber(total)} employees</strong><span>{activeFilterCount ? `${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'} applied` : 'Full dataset'}</span></div>
          <div className="table-toolbar-right"><span className="table-status"><i /> Live CSV records</span><span className="history-label">Historical outcome</span></div>
        </div>
        {loading ? <Loading label="Loading employee records…" /> : items.length ? (
          <div className="table-scroll">
            <table className="employee-table">
              <thead><tr><th>Employee #</th><th>Employee profile</th><th>Department / role</th><th>Tenure</th><th>Overtime</th><th>Job satisfaction</th><th>History</th><th aria-label="Actions" /></tr></thead>
              <tbody>{items.map((employee) => (
                <tr key={employee.EmployeeNumber}>
                  <td><span className="employee-id">#{employee.EmployeeNumber}</span></td>
                  <td><div className="employee-profile-cell"><span className="employee-initial">{String(employee.EmployeeNumber).slice(-2)}</span><div><strong>Employee {employee.EmployeeNumber}</strong><small>Age {employee.Age} · {formatNumber(employee.TotalWorkingYears)} yrs experience</small></div></div></td>
                  <td><div className="role-cell"><strong>{employee.JobRole}</strong><small>{employee.Department}</small></div></td>
                  <td><strong>{employee.YearsAtCompany} yrs</strong></td>
                  <td><Pill tone={employee.OverTime === 'Yes' ? 'coral' : 'neutral'}>{employee.OverTime}</Pill></td>
                  <td><div className="satisfaction-cell"><span>{employee.JobSatisfaction}/4</span><div className="satisfaction-track"><i style={{ width: `${Number(employee.JobSatisfaction) * 25}%` }} /></div></div></td>
                  <td><Pill tone={employee.Attrition === 'Yes' ? 'coral' : 'mint'}>{employee.Attrition === 'Yes' ? 'Attrition' : 'Retained'}</Pill></td>
                  <td><button className="table-action" onClick={() => onScore?.(employee.EmployeeNumber)} title="Assess this profile in Risk Studio"><UserRoundSearch size={15} /><span>Assess</span></button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : <EmptyState title="No employees found" detail="Try a different search or reset the filters." />}
        <div className="pagination-bar">
          <span>Showing {total ? formatNumber((page - 1) * pageSize + 1) : 0}–{formatNumber(Math.min(page * pageSize, total))} of {formatNumber(total)}</span>
          <div className="pagination-controls">
            <button className="pagination-button" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page <= 1 || loading}><ArrowLeft size={15} /> Previous</button>
            <span className="page-count">Page <b>{page}</b> of {totalPages}</span>
            <button className="pagination-button" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages || loading}>Next <ArrowRight size={15} /></button>
          </div>
        </div>
      </div>
      <div className="small-data-note explorer-note">Employee numbers are dataset identifiers and are not used by the model. Gender and marital status are not shown in individual scoring.</div>
    </>
  );
}
