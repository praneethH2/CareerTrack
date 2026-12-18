import { useEffect, useState } from 'react'
import { ArrowDownUp, ArrowRight, BriefcaseBusiness, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, Clock3, FilterX, LockKeyhole, LogOut, Mail, MapPin, Pencil, Plus, Search, Trash2, UserRound, X } from 'lucide-react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import useAuth from './context/useAuth'
import ProtectedRoute from './components/ProtectedRoute'
import { jobsApi } from './services/api'
import './App.css'

const STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected']
const SORT_FIELDS = [
  ['applicationDate', 'Application date'],
  ['interviewDate', 'Interview date'],
  ['companyName', 'Company'],
  ['jobTitle', 'Job title'],
  ['createdAt', 'Date added'],
]

const dateInputValue = (value) => {
  if (!value) return ''
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10)
}

const displayDate = (value) => {
  if (!value) return '—'
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? '—'
    : new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(date)
}

const errorMessage = (error) => (
  error.response?.data?.message || error.message || 'Something went wrong. Please try again.'
)

const emptyJob = () => ({
  companyName: '', jobTitle: '', location: '', jobType: '', applicationDate: new Date().toISOString().slice(0, 10),
  interviewDate: '', jobUrl: '', notes: '', status: 'Applied',
})

function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { login, register, isAuthenticated } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [values, setValues] = useState({ name: '', email: '', password: '' })
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (isAuthenticated) return <Navigate to="/" replace />

  const update = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
    setError('')
  }

  const submit = async (event) => {
    event.preventDefault()
    setError('')

    const email = values.email.trim()
    if (isRegister && !values.name.trim()) return setError('Please enter your name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setError('Enter a valid email address.')
    if (values.password.length < (isRegister ? 8 : 1)) {
      return setError(isRegister ? 'Password must be at least 8 characters.' : 'Enter your password.')
    }
    if (new TextEncoder().encode(values.password).length > 72) {
      return setError('Password must be no more than 72 bytes.')
    }

    setSubmitting(true)
    try {
      if (isRegister) {
        await register({ name: values.name.trim(), email, password: values.password })
      } else {
        await login({ email, password: values.password })
      }
      navigate(location.state?.from?.pathname || '/', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Unable to connect. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-art" aria-hidden="true">
        <div className="auth-art-top"><span className="brand-mark"><BriefcaseBusiness size={19} /></span> careertrack</div>
        <div className="art-copy">
          <span className="eyebrow">YOUR NEXT CHAPTER</span>
          <h1>Make your next move <span>count.</span></h1>
          <p>One calm place to organize every opportunity and keep your momentum going.</p>
          <div className="art-note"><CheckCircle2 size={18} /><span>Every application, in one clear view.</span></div>
        </div>
        <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
      </div>
      <section className="auth-panel">
        <div className="auth-mobile-brand"><span className="brand-mark"><BriefcaseBusiness size={18} /></span> careertrack</div>
        <div className="auth-form-wrap">
          <div className="auth-heading">
            <span className="eyebrow">{isRegister ? 'GET STARTED' : 'WELCOME BACK'}</span>
            <h2>{isRegister ? 'Create your account' : 'Sign in to CareerTrack'}</h2>
            <p>{isRegister ? 'Build a clearer path to your next opportunity.' : 'Your job search is right where you left it.'}</p>
          </div>
          {location.state?.sessionExpired && <div className="form-alert" role="status">Your session expired. Please sign in again.</div>}
          {error && <div className="form-alert" role="alert">{error}</div>}
          <form onSubmit={submit} className="auth-form">
            {isRegister && <label className="field-label">Full name<span className="input-wrap"><UserRound size={17} /><input autoComplete="name" name="name" value={values.name} onChange={update} placeholder="Your name" maxLength="100" required /></span></label>}
            <label className="field-label">Email address<span className="input-wrap"><Mail size={17} /><input autoComplete="email" name="email" type="email" value={values.email} onChange={update} placeholder="you@example.com" required /></span></label>
            <label className="field-label">Password<span className="input-wrap"><LockKeyhole size={17} /><input autoComplete={isRegister ? 'new-password' : 'current-password'} name="password" type="password" value={values.password} onChange={update} placeholder={isRegister ? 'At least 8 characters' : 'Your password'} maxLength="72" required /></span></label>
            <button className="button button-primary auth-submit" type="submit" disabled={submitting}>
              {submitting ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} {!submitting && <ArrowRight size={17} />}
            </button>
          </form>
          <p className="auth-switch">
            {isRegister ? 'Already have an account?' : 'New to CareerTrack?'}{' '}
            <Link to={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link>
          </p>
          <p className="auth-privacy">Your information stays private and secure.</p>
        </div>
      </section>
    </main>
  )
}

function Workspace() {
  const { user, logout } = useAuth()
  const [jobs, setJobs] = useState([])
  const [stats, setStats] = useState({ total: 0, byStatus: Object.fromEntries(STATUSES.map((status) => [status, 0])) })
  const [pagination, setPagination] = useState({ page: 1, limit: 10, total: 0, totalPages: 0 })
  const [filters, setFilters] = useState({
    search: '', status: '', jobType: '', location: '', applicationDateFrom: '', applicationDateTo: '',
    sortBy: 'applicationDate', sortOrder: 'desc',
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [modal, setModal] = useState(null)
  const [selectedJob, setSelectedJob] = useState(null)
  const [toast, setToast] = useState('')
  const [toastType, setToastType] = useState('success')

  useEffect(() => {
    let active = true
    const load = async () => {
      setLoading(true)
      setError('')
      const params = { ...filters, page: pagination.page, limit: pagination.limit }
      for (const key of Object.keys(params)) {
        if (params[key] === '') delete params[key]
      }
      try {
        const [list, dashboard] = await Promise.all([jobsApi.list(params), jobsApi.stats()])
        if (active) {
          if (
            (list.pagination.totalPages === 0 && pagination.page !== 1) ||
            (list.pagination.totalPages > 0 && pagination.page > list.pagination.totalPages)
          ) {
            setPagination((current) => ({ ...current, page: list.pagination.totalPages || 1 }))
            return
          }
          setJobs(list.jobs)
          setPagination((current) => ({ ...current, ...list.pagination }))
          setStats(dashboard)
        }
      } catch (requestError) {
        if (active) setError(errorMessage(requestError))
      } finally {
        if (active) setLoading(false)
      }
    }
    load()
    return () => { active = false }
  }, [filters, pagination.page, pagination.limit, reload])

  useEffect(() => {
    if (!toast) return undefined
    const timeout = window.setTimeout(() => setToast(''), 3500)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const setFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }))
    setPagination((current) => ({ ...current, page: 1 }))
  }

  const openNew = () => {
    setSelectedJob(null)
    setModal('form')
  }

  const openEdit = async (job) => {
    setModal('loading')
    try {
      const response = await jobsApi.get(job.id)
      setSelectedJob(response.job)
      setModal('form')
    } catch (requestError) {
      setModal(null)
      setToastType('error')
      setToast(errorMessage(requestError))
    }
  }

  const openDetails = async (job) => {
    setModal('loading')
    try {
      const response = await jobsApi.get(job.id)
      setSelectedJob(response.job)
      setModal('details')
    } catch (requestError) {
      setModal(null)
      setToastType('error')
      setToast(errorMessage(requestError))
    }
  }

  const saveJob = async (payload) => {
    try {
      if (selectedJob) await jobsApi.update(selectedJob.id, payload)
      else await jobsApi.create(payload)
      setModal(null)
      setToastType('success')
      setToast(selectedJob ? 'Application updated.' : 'Application added.')
      setReload((value) => value + 1)
    } catch (requestError) {
      throw new Error(errorMessage(requestError))
    }
  }

  const deleteJob = async (job) => {
    if (!window.confirm(`Delete the application for ${job.companyName}? This cannot be undone.`)) return
    try {
      await jobsApi.remove(job.id)
      setToastType('success')
      setToast('Application deleted.')
      setReload((value) => value + 1)
    } catch (requestError) {
      setToastType('error')
      setToast(errorMessage(requestError))
    }
  }

  const hasFilters = Object.entries(filters).some(([key, value]) => (
    !['sortBy', 'sortOrder'].includes(key) && value !== ''
  ))

  return (
    <div className="workspace">
      <header className="topbar">
        <Link className="brand" to="/"><span className="brand-mark"><BriefcaseBusiness size={18} /></span> careertrack</Link>
        <div className="topbar-user"><span className="user-name">{user?.name}</span><button className="button button-quiet" onClick={logout}><LogOut size={16} /> <span>Sign out</span></button></div>
      </header>
      <main className="workspace-main">
        <div className="page-title"><div><span className="eyebrow">YOUR JOB SEARCH</span><h1>Good to see you, {user?.name?.split(' ')[0] || 'there'}.</h1><p>Your next opportunity starts with a plan.</p></div><button className="button button-primary" onClick={openNew}><Plus size={18} /> Add application</button></div>
        <section className="stats-grid" aria-label="Application statistics">
          <div className="stat-card stat-total"><span className="stat-label">Total applications</span><strong>{stats.total}</strong><span className="stat-foot"><BriefcaseBusiness size={15} /> In your pipeline</span></div>
          {STATUSES.map((status) => <button key={status} className={`stat-card stat-${status.toLowerCase()} ${filters.status === status ? 'stat-active' : ''}`} onClick={() => setFilter('status', filters.status === status ? '' : status)}><span className="stat-label">{status}</span><strong>{stats.byStatus[status] || 0}</strong><span className="stat-foot"><span className={`status-dot ${status.toLowerCase()}`} /> Applications</span></button>)}
        </section>
        <div className="section-heading"><div><h2>Applications</h2><p>Keep track of every opportunity, all in one place.</p></div><span className="result-count">{pagination.total} {pagination.total === 1 ? 'application' : 'applications'}</span></div>
        <section className="filter-panel" aria-label="Search and filter applications">
          <label className="search-field"><Search size={17} /><input value={filters.search} onChange={(event) => setFilter('search', event.target.value)} placeholder="Search company, role, or location" aria-label="Search applications" maxLength="100" /></label>
          <label className="select-field"><span>Status</span><select value={filters.status} onChange={(event) => setFilter('status', event.target.value)}><option value="">All statuses</option>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={15} /></label>
          <label className="select-field"><span>Job type</span><input value={filters.jobType} onChange={(event) => setFilter('jobType', event.target.value)} placeholder="Any type" maxLength="80" /></label>
          <label className="select-field"><span>Location</span><input value={filters.location} onChange={(event) => setFilter('location', event.target.value)} placeholder="Any location" maxLength="150" /></label>
          <label className="date-filter"><span>Applied after</span><input type="date" value={filters.applicationDateFrom} onChange={(event) => setFilter('applicationDateFrom', event.target.value)} /></label>
          <label className="date-filter"><span>Applied before</span><input type="date" value={filters.applicationDateTo} onChange={(event) => setFilter('applicationDateTo', event.target.value)} /></label>
          <label className="select-field sort-field"><span>Sort by</span><select value={`${filters.sortBy}:${filters.sortOrder}`} onChange={(event) => { const [sortBy, sortOrder] = event.target.value.split(':'); setFilters((current) => ({ ...current, sortBy, sortOrder })); setPagination((current) => ({ ...current, page: 1 })) }}>{SORT_FIELDS.map(([key, label]) => <option key={key} value={`${key}:${filters.sortOrder}`}>{label} ({filters.sortOrder === 'asc' ? 'oldest' : 'newest'})</option>)}</select><ChevronDown size={15} /></label>
          <button className="sort-direction" type="button" aria-label={`Sort ${filters.sortOrder === 'asc' ? 'descending' : 'ascending'}`} title={`Currently ${filters.sortOrder === 'asc' ? 'ascending' : 'descending'}`} onClick={() => setFilters((current) => ({ ...current, sortOrder: current.sortOrder === 'asc' ? 'desc' : 'asc' }))}><ArrowDownUp size={17} /></button>
          {hasFilters && <button className="clear-filters" onClick={() => { setFilters((current) => ({ ...current, search: '', status: '', jobType: '', location: '', applicationDateFrom: '', applicationDateTo: '' })); setPagination((current) => ({ ...current, page: 1 })) }}><FilterX size={15} /> Clear filters</button>}
        </section>
        {error && <div className="page-alert" role="alert"><CircleAlert size={18} /><span>{error}</span><button className="button button-quiet" onClick={() => setReload((value) => value + 1)}>Try again</button></div>}
        <section className="jobs-panel">
          {loading ? <div className="loading-state"><span className="spinner" /> Loading applications…</div>
            : error ? null
              : jobs.length === 0 ? <div className="empty-state"><span className="empty-icon"><BriefcaseBusiness size={23} /></span><h3>{hasFilters ? 'No matching applications' : 'Your job tracker starts here'}</h3><p>{hasFilters ? 'Try adjusting your search or filters.' : 'Add your first application and keep your search organized.'}</p>{hasFilters ? <button className="button button-secondary" onClick={() => { setFilters((current) => ({ ...current, search: '', status: '', jobType: '', location: '', applicationDateFrom: '', applicationDateTo: '' })); setPagination((current) => ({ ...current, page: 1 })) }}>Clear filters</button> : <button className="button button-primary" onClick={openNew}><Plus size={17} /> Add application</button>}</div>
                : <div className="jobs-list">{jobs.map((job) => <article className="job-card" key={job.id}>
                  <div className="job-brand" aria-hidden="true">{job.companyName.slice(0, 1).toUpperCase()}</div>
                  <button className="job-main" onClick={() => openDetails(job)}><span className="job-company">{job.companyName}</span><span className="job-title">{job.jobTitle}</span><span className="job-meta">{job.location && <span><MapPin size={14} />{job.location}</span>}{job.jobType && <span>{job.jobType}</span>}</span></button>
                  <div className="job-dates"><span><CalendarDays size={14} /> Applied {displayDate(job.applicationDate)}</span>{job.interviewDate && <span className="interview-date"><Clock3 size={14} /> Interview {displayDate(job.interviewDate)}</span>}</div>
                  <span className={`status-pill ${job.status.toLowerCase()}`}><span className="status-dot" />{job.status}</span>
                  <div className="job-actions"><button title="View application" aria-label={`View ${job.companyName} application`} className="icon-button" onClick={() => openDetails(job)}><ArrowRight size={17} /></button><button title="Edit application" aria-label={`Edit ${job.companyName} application`} className="icon-button" onClick={() => openEdit(job)}><Pencil size={16} /></button><button title="Delete application" aria-label={`Delete ${job.companyName} application`} className="icon-button danger-icon" onClick={() => deleteJob(job)}><Trash2 size={16} /></button></div>
                </article>)}</div>}
          {pagination.totalPages > 0 && !loading && <div className="pagination"><span>Showing {Math.min((pagination.page - 1) * pagination.limit + 1, pagination.total)}–{Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}</span><div><button aria-label="Previous page" className="icon-button" disabled={pagination.page <= 1} onClick={() => setPagination((current) => ({ ...current, page: current.page - 1 }))}><ChevronLeft size={18} /></button><span>Page {pagination.page} of {pagination.totalPages}</span><button aria-label="Next page" className="icon-button" disabled={pagination.page >= pagination.totalPages} onClick={() => setPagination((current) => ({ ...current, page: current.page + 1 }))}><ChevronRight size={18} /></button></div></div>}
        </section>
      </main>
      {modal === 'form' && <JobForm job={selectedJob} onClose={() => setModal(null)} onSave={saveJob} />}
      {modal === 'details' && selectedJob && <JobDetails job={selectedJob} onClose={() => setModal(null)} onEdit={() => { setModal('form') }} />}
      {modal === 'loading' && <div className="modal-backdrop"><div className="modal-loading"><span className="spinner" /> Loading application…</div></div>}
      {toast && <div className={`toast ${toastType}`} role={toastType === 'error' ? 'alert' : 'status'}>{toastType === 'error' ? <CircleAlert size={17} /> : <Check size={17} />}{toast}<button aria-label="Dismiss message" onClick={() => setToast('')}><X size={16} /></button></div>}
    </div>
  )
}

function JobForm({ job, onClose, onSave }) {
  const [values, setValues] = useState(() => job ? {
    ...job,
    applicationDate: dateInputValue(job.applicationDate),
    interviewDate: dateInputValue(job.interviewDate),
    location: job.location || '',
    jobType: job.jobType || '',
    jobUrl: job.jobUrl || '',
    notes: job.notes || '',
  } : emptyJob())
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const change = (event) => {
    setValues((current) => ({ ...current, [event.target.name]: event.target.value }))
    setError('')
  }

  const submit = async (event) => {
    event.preventDefault()
    if (!values.companyName.trim() || !values.jobTitle.trim()) return setError('Company and job title are required.')
    if (values.companyName.trim().length > 150 || values.jobTitle.trim().length > 150) return setError('Company and job title must be 150 characters or fewer.')
    if (values.location.length > 150 || values.jobType.length > 80 || values.notes.length > 5000) return setError('Some fields exceed their maximum length.')
    if (values.jobUrl) {
      try {
        if (!['http:', 'https:'].includes(new URL(values.jobUrl).protocol)) throw new Error()
      } catch {
        return setError('Enter a valid HTTP or HTTPS job link.')
      }
    }
    if (!values.applicationDate) return setError('Application date is required.')

    const payload = {
      companyName: values.companyName.trim(),
      jobTitle: values.jobTitle.trim(),
      location: values.location.trim(),
      jobType: values.jobType.trim(),
      applicationDate: values.applicationDate,
      interviewDate: values.interviewDate || null,
      jobUrl: values.jobUrl.trim() || null,
      notes: values.notes.trim(),
      status: values.status,
    }
    setSaving(true)
    setError('')
    try {
      await onSave(payload)
    } catch (saveError) {
      setError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="job-form-title">
      <div className="modal-header"><div><span className="eyebrow">{job ? 'UPDATE YOUR TRACKER' : 'NEW OPPORTUNITY'}</span><h2 id="job-form-title">{job ? 'Edit application' : 'Add application'}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19} /></button></div>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <form className="job-form" onSubmit={submit}>
        <div className="form-grid"><label className="field-label">Company name<input name="companyName" value={values.companyName} onChange={change} maxLength="150" required autoFocus /></label><label className="field-label">Job title<input name="jobTitle" value={values.jobTitle} onChange={change} maxLength="150" required /></label><label className="field-label">Location<input name="location" value={values.location} onChange={change} maxLength="150" placeholder="Remote, city…" /></label><label className="field-label">Job type<input name="jobType" value={values.jobType} onChange={change} maxLength="80" placeholder="Full-time, contract…" /></label><label className="field-label">Application date<input type="date" name="applicationDate" value={values.applicationDate} onChange={change} required /></label><label className="field-label">Interview date<input type="date" name="interviewDate" value={values.interviewDate} onChange={change} /></label><label className="field-label form-full">Job URL<input type="url" name="jobUrl" value={values.jobUrl} onChange={change} maxLength="2048" placeholder="https://…" /></label><label className="field-label">Status<select name="status" value={values.status} onChange={change}>{STATUSES.map((status) => <option key={status}>{status}</option>)}</select></label><label className="field-label form-full">Notes<textarea name="notes" value={values.notes} onChange={change} maxLength="5000" rows="3" placeholder="A few details to remember…" /></label></div>
        <div className="modal-actions"><button type="button" className="button button-secondary" onClick={onClose} disabled={saving}>Cancel</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? 'Saving…' : job ? 'Save changes' : 'Add application'} {!saving && <Check size={16} />}</button></div>
      </form>
    </section>
  </div>
}

function JobDetails({ job, onClose, onEdit }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <section className="modal-card details-card" role="dialog" aria-modal="true" aria-labelledby="job-details-title">
      <div className="modal-header"><div><span className="eyebrow">APPLICATION DETAILS</span><h2 id="job-details-title">{job.companyName}</h2><p>{job.jobTitle}</p></div><button className="icon-button" onClick={onClose} aria-label="Close details"><X size={19} /></button></div>
      <div className="detail-content"><span className={`status-pill ${job.status.toLowerCase()}`}><span className="status-dot" />{job.status}</span><dl className="detail-grid"><div><dt>Location</dt><dd>{job.location || 'Not specified'}</dd></div><div><dt>Job type</dt><dd>{job.jobType || 'Not specified'}</dd></div><div><dt>Applied</dt><dd>{displayDate(job.applicationDate)}</dd></div><div><dt>Interview</dt><dd>{displayDate(job.interviewDate)}</dd></div></dl>{job.jobUrl && <a className="job-link" href={job.jobUrl} target="_blank" rel="noreferrer">View job posting <ArrowRight size={15} /></a>}{job.notes && <div className="detail-notes"><span className="eyebrow">NOTES</span><p>{job.notes}</p></div>}</div>
      <div className="modal-actions"><button className="button button-secondary" onClick={onClose}>Close</button><button className="button button-primary" onClick={onEdit}><Pencil size={16} /> Edit application</button></div>
    </section>
  </div>
}

function RouteContent() {
  return (
    <Routes>
      <Route path="/login" element={<AuthPage mode="login" />} />
      <Route path="/register" element={<AuthPage mode="register" />} />
      <Route element={<ProtectedRoute />}>
        <Route path="/*" element={<Workspace />} />
      </Route>
    </Routes>
  )
}

export default function App() {
  return <BrowserRouter><AuthProvider><RouteContent /></AuthProvider></BrowserRouter>
}
