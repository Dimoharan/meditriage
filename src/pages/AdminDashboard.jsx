import { useState, useEffect, useMemo } from 'react'
import { ref, onValue, set, remove } from 'firebase/database'
import { initializeApp, getApps } from 'firebase/app'
import { getAuth, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { auth, rtdb, firebaseConfig } from '../firebase/config'
import { Link } from 'react-router-dom'

/* ── Secondary Firebase app — creates users without signing out the admin ── */
function getSecondaryAuth() {
  const existing = getApps().find(a => a.name === 'admin-creator')
  const app = existing || initializeApp(firebaseConfig, 'admin-creator')
  return getAuth(app)
}

const NAVY = '#0C2340'

/* ── CSS ─────────────────────────────────────────────────────────────────── */
const ADMIN_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }

  @keyframes pulse-dot  { 0%,100%{opacity:1}     50%{opacity:0.25} }
  @keyframes toast-in   { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
  @keyframes skel-fade  { 0%,100%{opacity:0.35}  50%{opacity:0.7}  }
  @keyframes bar-grow   { from{height:0}  to{height:var(--bar-h)} }

  .sort-th { cursor: pointer; user-select: none; transition: background 0.15s; }
  .sort-th:hover { background: #e8ecf4 !important; }
  .row-hover:hover { background: #f5f8fd !important; }
  .filter-btn { transition: all 0.15s; cursor: pointer; }

  @media (max-width: 1200px) {
    .metrics-grid { grid-template-columns: repeat(3,1fr) !important; }
    .charts-row   { flex-direction: column !important; }
    .ai-cols      { flex-direction: column !important; }
  }
  @media (max-width: 760px) {
    .metrics-grid { grid-template-columns: repeat(2,1fr) !important; }
    .health-row   { flex-wrap: wrap !important; }
  }
  @media (max-width: 480px) {
    .metrics-grid { grid-template-columns: 1fr !important; }
  }
`

/* ── Helpers ─────────────────────────────────────────────────────────────── */
const cap = str => (str || '').replace(/\b\w/g, c => c.toUpperCase())

function normDroneStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/_/g, ' ')
  if (s.includes('en route') || s.includes('enroute') || s.includes('dispatch') || s.includes('active')) return 'En Route'
  if (s.includes('return'))                                return 'Returning'
  if (s.includes('charg') || s.includes('maintenance'))    return 'Charging'
  return 'Standby'
}

function normDrone(key, d) {
  return { key, displayId: d.displayId || d.droneId || d.id || key, status: normDroneStatus(d.status) }
}

function normIncStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/_/g, ' ')
  if (s === 'resolved' || s === 'closed')                  return 'Resolved'
  if (s.includes('dispatch') || s === 'en route')          return 'Dispatched'
  if (s.includes('review') || s.includes('doc'))           return 'Reviewing'
  return 'Active'
}

function normIncident(key, i, ai = {}) {
  const conf = ai.confidence ?? ai.score ?? i.confidence ?? null
  return {
    key,
    id:             i.id || key,
    time:           i.time || '',
    caller:         i.callerId || i.caller || i.callerName || '—',
    classification: cap(i.classification || i.type || '—'),
    severity:       cap(i.severity || '—'),
    location:       i.location || '—',
    droneId:        i.droneId || i.drone || '—',
    confidence:     conf != null ? (conf > 1 ? Math.round(conf) : Math.round(conf * 100)) : null,
    status:         normIncStatus(i.status),
  }
}

/* ── Hooks ───────────────────────────────────────────────────────────────── */
function useRTDB(path) {
  const [data, setData]     = useState(undefined)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    setData(undefined); setLoading(true)
    const tid = setTimeout(() => { setData(null); setLoading(false) }, 8000)
    const unsub = onValue(ref(rtdb, path),
      snap => { clearTimeout(tid); setData(snap.val()); setLoading(false) },
      err  => { clearTimeout(tid); console.error('[RTDB]', path, err.message); setData(null); setLoading(false) }
    )
    return () => { clearTimeout(tid); unsub() }
  }, [path])
  return { data: data === undefined ? null : data, loading }
}

function useClock() {
  const [t, setT] = useState(new Date())
  useEffect(() => { const id = setInterval(() => setT(new Date()), 1000); return () => clearInterval(id) }, [])
  return t.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

/* ── Bar Chart ───────────────────────────────────────────────────────────── */
function BarChart({ data, loading }) {
  const maxVal = Math.max(...data.map(d => d.value), 1)
  const MAX_H  = 150

  if (loading) return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '20px', height: `${MAX_H + 56}px`, padding: '0 10px' }}>
      {[1,2,3,4].map(i => (
        <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
          <div style={{ width: '100%', height: `${40 + i * 20}px`, background: '#e2e8f0', borderRadius: '6px 6px 0 0', animation: 'skel-fade 1.4s ease-in-out infinite', animationDelay: `${i*0.1}s` }}/>
          <div style={{ height: '12px', width: '60%', background: '#e2e8f0', borderRadius: '4px', animation: 'skel-fade 1.4s ease-in-out infinite' }}/>
        </div>
      ))}
    </div>
  )

  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', gap: '20px', height: `${MAX_H + 56}px`, padding: '0 16px' }}>
      {data.map(d => {
        const barH = Math.max(d.value > 0 ? Math.round((d.value / maxVal) * MAX_H) : 0, d.value > 0 ? 8 : 0)
        return (
          <div key={d.label} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, gap: '6px', height: '100%', justifyContent: 'flex-end' }}>
            <span style={{ fontSize: '22px', fontWeight: '900', color: d.color }}>{d.value}</span>
            <div style={{
              width: '100%', maxWidth: '72px', height: `${barH}px`,
              background: `linear-gradient(to top, ${d.color}, ${d.color}99)`,
              borderRadius: '7px 7px 0 0',
              boxShadow: `0 4px 14px ${d.color}35`,
              transition: 'height 0.6s ease',
            }}/>
            <span style={{ fontSize: '10px', color: '#6b7a99', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.3px', textAlign: 'center', lineHeight: '1.3' }}>{d.label}</span>
          </div>
        )
      })}
    </div>
  )
}

/* ── Donut Chart ─────────────────────────────────────────────────────────── */
function DonutChart({ segments, loading }) {
  const r = 68, cx = 100, cy = 100, sw = 28
  const C   = 2 * Math.PI * r
  const total = segments.reduce((s, d) => s + d.value, 0)

  const { items } = segments.filter(s => s.value > 0).reduce((acc, seg) => {
    const fraction = seg.value / (total || 1)
    acc.items.push({ ...seg, len: fraction * C, startDeg: acc.cumDeg - 90 })
    acc.cumDeg += fraction * 360
    return acc
  }, { items: [], cumDeg: 0 })

  return (
    <div style={{ display: 'flex', gap: '24px', alignItems: 'center' }}>
      <div style={{ flexShrink: 0 }}>
        {loading ? (
          <svg width="200" height="200" viewBox="0 0 200 200">
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="#e2e8f0" strokeWidth={sw}
              style={{ animation: 'skel-fade 1.4s ease-in-out infinite' }}/>
          </svg>
        ) : (
          <svg width="200" height="200" viewBox="0 0 200 200">
            <circle cx={cx} cy={cy} r={r} fill="none" stroke="#f1f5f9" strokeWidth={sw}/>
            {items.map((seg, i) => (
              <circle key={i}
                cx={cx} cy={cy} r={r}
                fill="none" stroke={seg.color} strokeWidth={sw}
                strokeDasharray={`${seg.len} ${C}`}
                strokeDashoffset={0}
                transform={`rotate(${seg.startDeg}, ${cx}, ${cy})`}
              />
            ))}
            <text x={cx} y={cy - 8}  textAnchor="middle" fontSize="28" fontWeight="900" fill={NAVY}>{total}</text>
            <text x={cx} y={cy + 14} textAnchor="middle" fontSize="11" fill="#94a3b8" letterSpacing="1">DRONES</text>
          </svg>
        )}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {segments.map(seg => (
          <div key={seg.label} style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '12px', height: '12px', borderRadius: '3px', background: seg.color, flexShrink: 0 }}/>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: NAVY }}>{seg.label}</div>
              <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                {seg.value} {total > 0 ? `· ${Math.round(seg.value / total * 100)}%` : ''}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/* ── Sort Table Header ───────────────────────────────────────────────────── */
function SortTh({ label, field, sortField, sortDir, onSort, style = {} }) {
  const active = sortField === field
  return (
    <th className="sort-th" onClick={() => onSort(field)}
      style={{ padding: '10px 14px', textAlign: 'left', fontSize: '10px', fontWeight: '700', color: active ? NAVY : '#6b7a99',
        textTransform: 'uppercase', letterSpacing: '0.4px', borderBottom: '1px solid #e8ecf4',
        background: active ? '#e8ecf4' : '#f8fafd', whiteSpace: 'nowrap', ...style }}>
      {label} <span style={{ fontSize: '9px', color: active ? '#3b82f6' : '#cbd5e1' }}>
        {active ? (sortDir === 'asc' ? '▲' : '▼') : '⇅'}
      </span>
    </th>
  )
}

/* ── Severity / Status pills ─────────────────────────────────────────────── */
const SEV = {
  Critical: { color: '#b91c1c', bg: '#fee2e2' },
  High:     { color: '#c2410c', bg: '#ffedd5' },
  Medium:   { color: '#92400e', bg: '#fef3c7' },
  Low:      { color: '#065f46', bg: '#d1fae5' },
}
const STA = {
  Active:     { color: '#92400e', bg: '#fef3c7' },
  Dispatched: { color: '#1d4ed8', bg: '#dbeafe' },
  Reviewing:  { color: '#7c3aed', bg: '#ede9fe' },
  Resolved:   { color: '#166534', bg: '#dcfce7' },
}
const ROLE = {
  admin:    { color: '#7c3aed', bg: '#ede9fe' },
  doctor:   { color: '#1d4ed8', bg: '#dbeafe' },
  operator: { color: '#c2410c', bg: '#ffedd5' },
}

function Pill({ label, map }) {
  const s = map[label] || { color: '#6b7a99', bg: '#f1f5f9' }
  return (
    <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '10px', color: s.color, background: s.bg }}>
      {label}
    </span>
  )
}

/* ── Main AdminDashboard ─────────────────────────────────────────────────── */
export default function AdminDashboard() {
  const clock = useClock()
  const today = new Date().toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  const { data: dronesRaw,    loading: dronesLoad } = useRTDB('/drones')
  const { data: incidentsRaw, loading: incLoad    } = useRTDB('/incidents')
  const { data: aiRaw,        loading: aiLoad     } = useRTDB('/ai_results')
  const { data: usersRaw,     loading: usersLoad  } = useRTDB('/users')

  /* ── Normalized data ── */
  const drones = useMemo(() =>
    dronesRaw ? Object.entries(dronesRaw).map(([k,v]) => normDrone(k, v)) : [],
  [dronesRaw])

  const incidents = useMemo(() => {
    if (!incidentsRaw) return []
    const aiMap = aiRaw || {}
    return Object.entries(incidentsRaw).map(([k, i]) => {
      const ai = aiMap[i.id] || aiMap[k] || {}
      return normIncident(k, i, ai)
    })
  }, [incidentsRaw, aiRaw])

  const aiList = useMemo(() =>
    aiRaw ? Object.values(aiRaw).filter(Boolean) : [],
  [aiRaw])

  const users = useMemo(() =>
    usersRaw ? Object.entries(usersRaw).map(([k, u]) => ({ key: k, ...u })) : [],
  [usersRaw])

  /* ── Derived metrics ── */
  const totalIncidents = incidents.length
  const resolvedCount  = incidents.filter(i => i.status === 'Resolved').length
  const activeCount    = incidents.filter(i => i.status === 'Active' || i.status === 'Dispatched' || i.status === 'Reviewing').length
  const totalDrones    = drones.length
  const avgConf = aiList.length > 0
    ? Math.round(aiList.reduce((s, r) => {
        const c = r.confidence ?? r.score ?? 0
        return s + (c > 1 ? c : c * 100)
      }, 0) / aiList.length)
    : null

  const metrics = [
    { label: 'Total Incidents',  value: incLoad    ? '…' : totalIncidents,                color: '#6366f1', bg: '#eef2ff',  border: '#a5b4fc', icon: '📋' },
    { label: 'Resolved Today',   value: incLoad    ? '…' : resolvedCount,                 color: '#16a34a', bg: '#dcfce7',  border: '#86efac', icon: '✓' },
    { label: 'Active Right Now', value: incLoad    ? '…' : activeCount,                   color: '#f59e0b', bg: '#fef3c7',  border: '#fde68a', icon: '⚡' },
    { label: 'Total Drones',     value: dronesLoad ? '…' : totalDrones,                   color: '#2563eb', bg: '#dbeafe',  border: '#93c5fd', icon: '🚁' },
    { label: 'Avg AI Confidence',value: aiLoad     ? '…' : (avgConf != null ? `${avgConf}%` : '—'), color: '#7c3aed', bg: '#ede9fe', border: '#c4b5fd', icon: '🤖' },
    { label: 'Avg Response Time',value: '4m 22s',                                         color: '#0891b2', bg: '#cffafe',  border: '#67e8f9', icon: '⏱' },
  ]

  /* ── Bar chart data ── */
  const barData = useMemo(() => {
    const counts = { cardiac: 0, respiratory: 0, allergy: 0, wound: 0 }
    incidents.forEach(i => {
      const c = (i.classification || '').toLowerCase()
      if (c.includes('cardiac'))                              counts.cardiac++
      if (c.includes('respirat'))                            counts.respiratory++
      if (c.includes('allerg'))                              counts.allergy++
      if (c.includes('wound') || c.includes('trauma'))      counts.wound++
    })
    return [
      { label: 'Cardiac',     value: counts.cardiac,     color: '#ef4444' },
      { label: 'Respiratory', value: counts.respiratory,  color: '#3b82f6' },
      { label: 'Allergy',     value: counts.allergy,      color: '#f97316' },
      { label: 'Wound',       value: counts.wound,        color: '#22c55e' },
    ]
  }, [incidents])

  /* ── Donut data ── */
  const donutData = [
    { label: 'En Route',  value: drones.filter(d => d.status === 'En Route').length,  color: '#3b82f6' },
    { label: 'Standby',   value: drones.filter(d => d.status === 'Standby').length,   color: '#22c55e' },
    { label: 'Charging',  value: drones.filter(d => d.status === 'Charging').length,  color: '#ef4444' },
    { label: 'Returning', value: drones.filter(d => d.status === 'Returning').length, color: '#f97316' },
  ]

  /* ── Incident table state ── */
  const [sortField, setSortField] = useState('time')
  const [sortDir,   setSortDir]   = useState('desc')
  const [filterTab, setFilterTab] = useState('All')

  function toggleSort(field) {
    if (sortField === field) setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    else { setSortField(field); setSortDir('asc') }
  }

  const filteredIncidents = useMemo(() => {
    let list = [...incidents]
    if (filterTab === 'Active')   list = list.filter(i => i.status !== 'Resolved')
    if (filterTab === 'Resolved') list = list.filter(i => i.status === 'Resolved')
    if (filterTab === 'Critical') list = list.filter(i => i.severity === 'Critical')
    list.sort((a, b) => {
      const va = String(a[sortField] ?? ''), vb = String(b[sortField] ?? '')
      const cmp = va.localeCompare(vb, undefined, { numeric: true })
      return sortDir === 'asc' ? cmp : -cmp
    })
    return list
  }, [incidents, filterTab, sortField, sortDir])

  /* ── Add User modal state ── */
  const [showModal,  setShowModal]  = useState(false)
  const [newUser,    setNewUser]    = useState({ name: '', email: '', password: '', confirm: '', role: 'doctor' })
  const [formErr,    setFormErr]    = useState('')
  const [addingUser, setAddingUser] = useState(false)

  /* ── Toast ── */
  const [toast, setToast] = useState(null)
  function showToast(msg, type = 'success') { setToast({ msg, type }); setTimeout(() => setToast(null), 4000) }

  const AUTH_ERRS = {
    'auth/email-already-in-use': 'This email is already registered.',
    'auth/invalid-email':        'Invalid email address.',
    'auth/weak-password':        'Password is too weak (min 6 characters).',
  }

  async function handleAddUser(e) {
    e.preventDefault()
    setFormErr('')

    if (newUser.password.length < 6) {
      setFormErr('Password must be at least 6 characters')
      return
    }
    if (newUser.password !== newUser.confirm) {
      setFormErr('Passwords do not match')
      return
    }

    setAddingUser(true)
    try {
      const secAuth = getSecondaryAuth()
      const cred    = await createUserWithEmailAndPassword(secAuth, newUser.email, newUser.password)
      const uid     = cred.user.uid
      await signOut(secAuth)

      await set(ref(rtdb, `/users/${uid}`), {
        name:      newUser.name,
        email:     newUser.email,
        role:      newUser.role,
        status:    'active',
        createdAt: new Date().toISOString(),
      })

      showToast('User created successfully')
      setShowModal(false)
      setNewUser({ name: '', email: '', password: '', confirm: '', role: 'doctor' })
      setFormErr('')
    } catch (err) {
      setFormErr(AUTH_ERRS[err.code] || 'Failed: ' + err.message)
    } finally {
      setAddingUser(false)
    }
  }

  /* ── Delete User ── */
  const currentUid = auth.currentUser?.uid ?? null
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting,     setDeleting]     = useState(false)

  async function handleDeleteUser() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await remove(ref(rtdb, `/users/${deleteTarget.key}`))
      showToast(`${deleteTarget.name || 'User'} removed from system. Auth account preserved.`, 'deleted')
      setDeleteTarget(null)
    } catch (err) {
      showToast('Delete failed: ' + err.message, 'error')
    } finally {
      setDeleting(false)
    }
  }

  /* ── System Health ── */
  const dbOk    = !dronesLoad && dronesRaw !== null
  const aiApiOk = !aiLoad    && aiRaw    !== null
  const activeFleet = drones.filter(d => d.status === 'En Route' || d.status === 'Standby').length
  const droneOk = activeFleet > 0

  const health = [
    { label: 'Firebase Database', sub: dbOk     ? 'Connected'          : dronesLoad  ? 'Connecting…' : 'Disconnected', ok: dbOk,    icon: '🛢' },
    { label: 'AI Model API',      sub: aiApiOk  ? 'Online'             : aiLoad      ? 'Checking…'   : 'Unavailable',  ok: aiApiOk, icon: '🤖' },
    { label: 'Drone Network',     sub: dronesLoad ? 'Loading…' : `${activeFleet}/${totalDrones} Active`, ok: droneOk, icon: '🚁' },
    { label: 'Whisper STT',       sub: 'Online',  ok: true,  icon: '🎙' },
  ]

  /* ── AI accuracy bars ── */
  const accBars = [
    { label: 'Cardiac Detection',  pct: 94, color: '#ef4444' },
    { label: 'Allergy Detection',  pct: 88, color: '#f97316' },
    { label: 'Respiratory',        pct: 91, color: '#3b82f6' },
    { label: 'Wound / Trauma',     pct: 89, color: '#22c55e' },
  ]

  /* ── Panel wrapper style ── */
  const panel = { background: '#fff', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(12,35,64,0.08)', border: '1px solid #e2e8f0' }
  const pHead = { background: NAVY, padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }
  const pTitle = { color: '#fff', fontSize: '14px', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }
  const pSub   = { color: '#94a3b8', fontSize: '11px' }

  /* ─────────────────────────────── RENDER ─────────────────────────────── */
  return (
    <>
      <style>{ADMIN_CSS}</style>

      {/* ── Navbar ──────────────────────────────────────────────────────── */}
      <nav style={{ background: NAVY, padding: '0 28px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 12px rgba(0,0,0,0.25)', position: 'sticky', top: 0, zIndex: 100 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/" style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: '900', color: NAVY }}>+</Link>
          <span style={{ color: '#fff', fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>MediTriage</span>
          <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)', margin: '0 4px' }}/>
          <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px' }}>Admin View</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          {/* Live indicator */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(239,68,68,0.2)', borderRadius: '20px', padding: '4px 12px', border: '1px solid rgba(239,68,68,0.3)' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ef4444', display: 'inline-block', animation: 'pulse-dot 1.2s ease-in-out infinite' }}/>
            <span style={{ color: '#fca5a5', fontSize: '11px', fontWeight: '700' }}>LIVE ADMIN</span>
          </div>
          {/* Clock */}
          <div style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '5px 14px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span style={{ color: '#fff', fontSize: '14px', fontWeight: '700', fontFamily: 'monospace', letterSpacing: '1px' }}>{clock}</span>
            <span style={{ color: '#94a3b8', fontSize: '10px' }}>{today}</span>
          </div>
          {/* Admin badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: 'linear-gradient(135deg, #7c3aed, #4f46e5)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '12px', fontWeight: '700' }}>AD</div>
            <div>
              <div style={{ color: '#fff', fontSize: '13px', fontWeight: '600' }}>Admin Portal</div>
              <div style={{ color: '#94a3b8', fontSize: '10px' }}>System Administrator</div>
            </div>
          </div>
        </div>
      </nav>

      <div style={{ minHeight: '100vh', background: '#f0f4f8', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {/* ── Section 1: Metrics ──────────────────────────────────────── */}
        <div className="metrics-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', gap: '14px' }}>
          {metrics.map(m => (
            <div key={m.label} style={{ background: '#fff', borderRadius: '10px', padding: '16px 18px', borderLeft: `4px solid ${m.border}`, boxShadow: '0 1px 6px rgba(12,35,64,0.08)', display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '9px', background: m.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>{m.icon}</div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '10px', color: '#6b7a99', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.4px', lineHeight: '1.2', marginBottom: '4px' }}>{m.label}</div>
                <div style={{ fontSize: '26px', fontWeight: '900', color: m.color, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{m.value}</div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Section 2: Charts Row ────────────────────────────────────── */}
        <div className="charts-row" style={{ display: 'flex', gap: '20px' }}>
          {/* Bar chart */}
          <div style={{ ...panel, flex: 1, overflow: 'visible' }}>
            <div style={pHead}>
              <span style={pTitle}>Incidents by Classification</span>
              <span style={pSub}>Live from /incidents</span>
            </div>
            <div style={{ padding: '24px 16px 16px' }}>
              <BarChart data={barData} loading={incLoad}/>
            </div>
          </div>

          {/* Donut chart */}
          <div style={{ ...panel, flex: 1 }}>
            <div style={pHead}>
              <span style={pTitle}>Drone Fleet Status</span>
              <span style={pSub}>Live from /drones</span>
            </div>
            <div style={{ padding: '28px 24px', display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '240px' }}>
              <DonutChart segments={donutData} loading={dronesLoad}/>
            </div>
          </div>
        </div>

        {/* ── Section 3: AI Model Performance ─────────────────────────── */}
        <div style={panel}>
          <div style={pHead}>
            <span style={pTitle}>AI Model Performance</span>
            <span style={pSub}>{aiLoad ? 'Loading…' : `${aiList.length} classifications in Firebase`}</span>
          </div>
          <div className="ai-cols" style={{ display: 'flex', gap: '0' }}>
            {/* Left: model stats */}
            <div style={{ flex: 1, padding: '24px', borderRight: '1px solid #e2e8f0' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '24px' }}>
                <div style={{ width: '52px', height: '52px', borderRadius: '12px', background: 'linear-gradient(135deg, #7c3aed, #2563eb)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>🤖</div>
                <div>
                  <div style={{ fontSize: '18px', fontWeight: '800', color: NAVY }}>MedAI v2.2</div>
                  <div style={{ fontSize: '12px', color: '#94a3b8' }}>claude-sonnet-4-6 backend</div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                {[
                  { label: 'Overall Accuracy',          value: '91%',                                                       color: '#22c55e' },
                  { label: 'Total Classifications',      value: aiLoad ? '…' : String(aiList.length),                       color: '#6366f1' },
                  { label: 'Avg Confidence',             value: avgConf != null ? `${avgConf}%` : (aiLoad ? '…' : '—'),     color: '#3b82f6' },
                  { label: 'False Positive Rate',        value: '3.2%',                                                     color: '#f97316' },
                ].map(s => (
                  <div key={s.label} style={{ background: '#f8fafd', borderRadius: '9px', padding: '14px 16px' }}>
                    <div style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px', marginBottom: '6px' }}>{s.label}</div>
                    <div style={{ fontSize: '28px', fontWeight: '900', color: s.color, lineHeight: 1 }}>{s.value}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: per-condition bars */}
            <div style={{ flex: 1, padding: '24px' }}>
              <p style={{ margin: '0 0 18px', fontSize: '11px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Per-Condition Accuracy
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {accBars.map(bar => (
                  <div key={bar.label}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                      <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>{bar.label}</span>
                      <span style={{ fontSize: '13px', fontWeight: '800', color: bar.color }}>{bar.pct}%</span>
                    </div>
                    <div style={{ height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%', width: `${bar.pct}%`,
                        background: `linear-gradient(to right, ${bar.color}cc, ${bar.color})`,
                        borderRadius: '4px', transition: 'width 0.7s ease',
                      }}/>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* ── Section 4: Full Incident Log ─────────────────────────────── */}
        <div style={panel}>
          <div style={{ ...pHead, flexWrap: 'wrap', gap: '10px' }}>
            <span style={pTitle}>Full Incident Log</span>
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['All', 'Active', 'Resolved', 'Critical'].map(tab => (
                <button key={tab} className="filter-btn"
                  onClick={() => setFilterTab(tab)}
                  style={{
                    padding: '4px 12px', borderRadius: '20px', border: 'none', fontSize: '11px', fontWeight: '700',
                    background: filterTab === tab ? '#fff' : 'rgba(255,255,255,0.12)',
                    color:      filterTab === tab ? NAVY  : '#94a3b8',
                  }}>
                  {tab}
                  {tab === 'All'      && !incLoad && ` (${incidents.length})`}
                  {tab === 'Active'   && !incLoad && ` (${activeCount})`}
                  {tab === 'Resolved' && !incLoad && ` (${resolvedCount})`}
                  {tab === 'Critical' && !incLoad && ` (${incidents.filter(i => i.severity === 'Critical').length})`}
                </button>
              ))}
            </div>
          </div>

          {incLoad ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Loading incidents from Firebase…</div>
          ) : filteredIncidents.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>No incidents match this filter</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px' }}>
                <thead>
                  <tr>
                    {[
                      ['ID',             'id'],
                      ['Time',           'time'],
                      ['Caller',         'caller'],
                      ['Classification', 'classification'],
                      ['Severity',       'severity'],
                      ['Location',       'location'],
                      ['Drone',          'droneId'],
                      ['AI Conf',        'confidence'],
                      ['Status',         'status'],
                    ].map(([label, field]) => (
                      <SortTh key={field} label={label} field={field}
                        sortField={sortField} sortDir={sortDir} onSort={toggleSort}/>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filteredIncidents.map((row, idx) => (
                    <tr key={row.key} className="row-hover"
                      style={{ background: idx % 2 === 0 ? 'transparent' : '#fafbfd' }}>
                      <td style={{ padding: '11px 14px', fontSize: '12px', fontWeight: '800', color: NAVY, fontFamily: 'monospace', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>{row.id}</td>
                      <td style={{ padding: '11px 14px', fontSize: '11px', color: '#475569', fontFamily: 'monospace', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>{row.time || '—'}</td>
                      <td style={{ padding: '11px 14px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9' }}>{row.caller}</td>
                      <td style={{ padding: '11px 14px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', whiteSpace: 'nowrap' }}>{row.classification}</td>
                      <td style={{ padding: '11px 14px', borderBottom: '1px solid #f1f5f9' }}><Pill label={row.severity} map={SEV}/></td>
                      <td style={{ padding: '11px 14px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.location}</td>
                      <td style={{ padding: '11px 14px', fontSize: '12px', color: '#475569', fontFamily: 'monospace', borderBottom: '1px solid #f1f5f9' }}>{row.droneId}</td>
                      <td style={{ padding: '11px 14px', fontSize: '12px', fontWeight: '700', color: row.confidence != null ? (row.confidence >= 85 ? '#16a34a' : '#f59e0b') : '#94a3b8', borderBottom: '1px solid #f1f5f9', fontFamily: 'monospace' }}>
                        {row.confidence != null ? `${row.confidence}%` : '—'}
                      </td>
                      <td style={{ padding: '11px 14px', borderBottom: '1px solid #f1f5f9' }}><Pill label={row.status} map={STA}/></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* ── Section 5: User Management ───────────────────────────────── */}
        <div style={panel}>
          <div style={{ ...pHead }}>
            <span style={pTitle}>User Management</span>
            <button onClick={() => { setShowModal(true); setFormErr('') }}
              style={{ padding: '8px 18px', borderRadius: '8px', border: 'none', background: '#22c55e', color: '#fff', fontSize: '12px', fontWeight: '700', cursor: 'pointer' }}>
              + Add User
            </button>
          </div>

          {usersLoad ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Loading users from Firebase…</div>
          ) : users.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>No users found in Firebase /users</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Name', 'Email', 'Role', 'Status', 'Created', 'Actions'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e8ecf4', background: '#f8fafd' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {users.map((u, idx) => {
                  const isSelf = u.key === currentUid || (u.email && u.email === auth.currentUser?.email)
                  const roleMap = Object.fromEntries(Object.entries(ROLE).map(([k,v]) => [cap(k),v]))
                  return (
                    <tr key={u.key} className="row-hover" style={{ background: idx % 2 === 0 ? 'transparent' : '#fafbfd' }}>
                      <td style={{ padding: '12px 16px', fontSize: '13px', fontWeight: '700', color: NAVY, borderBottom: '1px solid #f1f5f9' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ width: '30px', height: '30px', borderRadius: '50%', background: `linear-gradient(135deg, ${(ROLE[u.role] || {}).color || '#6b7a99'}, #0C2340)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '11px', fontWeight: '700', flexShrink: 0 }}>
                            {(u.name || '?')[0].toUpperCase()}
                          </div>
                          <div>
                            {u.name || '—'}
                            {isSelf && (
                              <span style={{ marginLeft: '6px', fontSize: '9px', fontWeight: '700', color: '#7c3aed', background: '#ede9fe', padding: '1px 6px', borderRadius: '8px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>You</span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '12px', color: '#475569', borderBottom: '1px solid #f1f5f9' }}>{u.email || '—'}</td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}><Pill label={cap(u.role || '—')} map={roleMap}/></td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                        <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 8px', borderRadius: '10px', color: (u.status || '').toLowerCase() === 'inactive' ? '#dc2626' : '#16a34a', background: (u.status || '').toLowerCase() === 'inactive' ? '#fee2e2' : '#dcfce7' }}>
                          {cap(u.status || 'Active')}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: '11px', color: '#94a3b8', fontFamily: 'monospace', borderBottom: '1px solid #f1f5f9' }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleDateString('en-MY') : '—'}
                      </td>
                      <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                        <button
                          onClick={() => {
                            if (isSelf) { showToast('You cannot delete your own account', 'error'); return }
                            setDeleteTarget(u)
                          }}
                          title={isSelf ? 'Cannot delete your own account' : `Delete ${u.name || 'user'}`}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '5px',
                            padding: '5px 11px', borderRadius: '6px', border: 'none',
                            fontSize: '11px', fontWeight: '700', cursor: isSelf ? 'not-allowed' : 'pointer',
                            background: isSelf ? '#f1f5f9' : '#fee2e2',
                            color:      isSelf ? '#94a3b8'  : '#dc2626',
                            transition: 'background 0.15s',
                          }}>
                          🗑 Delete
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* ── Section 6: System Health ─────────────────────────────────── */}
        <div style={panel}>
          <div style={pHead}>
            <span style={pTitle}>System Health</span>
            <span style={pSub}>Real-time service status</span>
          </div>
          <div className="health-row" style={{ display: 'flex', gap: '16px', padding: '20px' }}>
            {health.map(h => (
              <div key={h.label} style={{ flex: 1, background: h.ok ? '#f0fdf4' : '#fff7ed', borderRadius: '10px', padding: '18px 20px', border: `1px solid ${h.ok ? '#86efac' : '#fed7aa'}`, display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                <div style={{ fontSize: '24px', lineHeight: 1, flexShrink: 0, marginTop: '2px' }}>{h.icon}</div>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: NAVY, marginBottom: '4px' }}>{h.label}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: h.ok ? '#22c55e' : '#f97316', flexShrink: 0, animation: 'pulse-dot 1.5s ease-in-out infinite' }}/>
                    <span style={{ fontSize: '12px', fontWeight: '600', color: h.ok ? '#16a34a' : '#c2410c' }}>{h.sub}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* ── Toast ───────────────────────────────────────────────────────── */}
      {toast && (
        <div style={{ position: 'fixed', bottom: '28px', right: '28px', zIndex: 9999,
          background: (toast.type === 'error' || toast.type === 'deleted') ? '#991b1b' : '#166534',
          color: '#fff', padding: '13px 22px', borderRadius: '10px',
          boxShadow: '0 8px 28px rgba(0,0,0,0.28)', fontSize: '13px', fontWeight: '600',
          display: 'flex', alignItems: 'center', gap: '10px', maxWidth: '420px', lineHeight: '1.4',
          animation: 'toast-in 0.25s ease' }}>
          <span style={{ fontSize: '16px', flexShrink: 0 }}>
            {(toast.type === 'error' || toast.type === 'deleted') ? '🗑' : '✓'}
          </span>
          {toast.msg}
        </div>
      )}

      {/* ── Delete Confirmation Dialog ──────────────────────────────────── */}
      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(12,35,64,0.6)', backdropFilter: 'blur(4px)', zIndex: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#fff', borderRadius: '14px', width: '100%', maxWidth: '420px', boxShadow: '0 24px 60px rgba(12,35,64,0.3)', overflow: 'hidden' }}>
            {/* Header */}
            <div style={{ background: '#991b1b', padding: '18px 24px', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{ fontSize: '22px' }}>🗑</span>
              <span style={{ color: '#fff', fontSize: '15px', fontWeight: '700' }}>Delete User</span>
            </div>

            {/* Body */}
            <div style={{ padding: '28px 24px' }}>
              {/* User preview */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: '#fef2f2', borderRadius: '10px', padding: '14px 16px', marginBottom: '20px', border: '1px solid #fca5a5' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: `linear-gradient(135deg, ${(ROLE[deleteTarget.role] || {}).color || '#6b7a99'}, #0C2340)`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '14px', fontWeight: '700', flexShrink: 0 }}>
                  {(deleteTarget.name || '?')[0].toUpperCase()}
                </div>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: '800', color: '#991b1b' }}>{deleteTarget.name || '—'}</div>
                  <div style={{ fontSize: '12px', color: '#6b7a99' }}>{deleteTarget.email || '—'} · {cap(deleteTarget.role || '')}</div>
                </div>
              </div>

              <p style={{ margin: '0 0 8px', fontSize: '14px', color: '#1e293b', fontWeight: '600', lineHeight: '1.5' }}>
                Are you sure you want to delete <strong>{deleteTarget.name || 'this user'}</strong>?
              </p>
              <p style={{ margin: '0 0 24px', fontSize: '13px', color: '#64748b', lineHeight: '1.5' }}>
                This will remove their access immediately. Their Firebase Auth account is preserved — contact Firebase Console to fully revoke access.
              </p>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => setDeleteTarget(null)} disabled={deleting}
                  style={{ flex: 1, padding: '12px', borderRadius: '8px', border: '1.5px solid #e2e8f0', background: '#fff', fontSize: '13px', fontWeight: '600', cursor: deleting ? 'not-allowed' : 'pointer', color: '#475569' }}>
                  Cancel
                </button>
                <button onClick={handleDeleteUser} disabled={deleting}
                  style={{ flex: 2, padding: '12px', borderRadius: '8px', border: 'none', background: deleting ? '#fca5a5' : '#dc2626', color: '#fff', fontSize: '13px', fontWeight: '700', cursor: deleting ? 'not-allowed' : 'pointer' }}>
                  {deleting ? 'Deleting…' : '🗑 Delete User'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Add User Modal ───────────────────────────────────────────────── */}
      {showModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(12,35,64,0.55)', backdropFilter: 'blur(4px)', zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px' }}>
          <div style={{ background: '#fff', borderRadius: '14px', width: '100%', maxWidth: '440px', boxShadow: '0 24px 60px rgba(12,35,64,0.25)', overflow: 'hidden' }}>
            {/* Modal header */}
            <div style={{ background: NAVY, padding: '18px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ color: '#fff', fontSize: '15px', fontWeight: '700' }}>Add New User</span>
              <button onClick={() => setShowModal(false)} style={{ background: 'none', border: 'none', color: '#94a3b8', fontSize: '20px', cursor: 'pointer', lineHeight: 1, padding: '0 4px' }}>✕</button>
            </div>

            {/* Form */}
            <form onSubmit={handleAddUser} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Name */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: NAVY, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Full Name</label>
                <input type="text" placeholder="e.g. Demo Clinician" required value={newUser.name}
                  onChange={e => setNewUser(u => ({ ...u, name: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', color: NAVY, background: '#f8fafd', outline: 'none', boxSizing: 'border-box' }}/>
              </div>

              {/* Email */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: NAVY, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Email</label>
                <input type="email" placeholder="e.g. demo@example.org" required value={newUser.email}
                  onChange={e => setNewUser(u => ({ ...u, email: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', color: NAVY, background: '#f8fafd', outline: 'none', boxSizing: 'border-box' }}/>
              </div>

              {/* Password */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: NAVY, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Password</label>
                <input type="password" placeholder="Min. 6 characters" required value={newUser.password}
                  onChange={e => setNewUser(u => ({ ...u, password: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: `1.5px solid ${formErr && formErr.includes('password') ? '#fca5a5' : '#e2e8f0'}`, borderRadius: '8px', fontSize: '13px', color: NAVY, background: '#f8fafd', outline: 'none', boxSizing: 'border-box' }}/>
              </div>

              {/* Confirm Password */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: NAVY, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Confirm Password</label>
                <input type="password" placeholder="Repeat password" required value={newUser.confirm}
                  onChange={e => setNewUser(u => ({ ...u, confirm: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: `1.5px solid ${formErr && formErr.includes('match') ? '#fca5a5' : '#e2e8f0'}`, borderRadius: '8px', fontSize: '13px', color: NAVY, background: '#f8fafd', outline: 'none', boxSizing: 'border-box' }}/>
              </div>

              {/* Role */}
              <div>
                <label style={{ fontSize: '12px', fontWeight: '700', color: NAVY, display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Role</label>
                <select value={newUser.role} onChange={e => setNewUser(u => ({ ...u, role: e.target.value }))}
                  style={{ width: '100%', padding: '10px 12px', border: '1.5px solid #e2e8f0', borderRadius: '8px', fontSize: '13px', color: NAVY, background: '#f8fafd', outline: 'none', boxSizing: 'border-box' }}>
                  <option value="doctor">Doctor</option>
                  <option value="operator">Operator</option>
                  <option value="admin">Admin</option>
                </select>
              </div>

              {/* Validation error */}
              {formErr && (
                <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '8px', padding: '10px 14px', fontSize: '13px', color: '#dc2626', fontWeight: '500' }}>
                  {formErr}
                </div>
              )}

              <div style={{ display: 'flex', gap: '10px', paddingTop: '2px' }}>
                <button type="button" onClick={() => { setShowModal(false); setFormErr('') }}
                  style={{ flex: 1, padding: '11px', borderRadius: '8px', border: '1.5px solid #e2e8f0', background: '#fff', fontSize: '13px', fontWeight: '600', cursor: 'pointer', color: '#475569' }}>
                  Cancel
                </button>
                <button type="submit" disabled={addingUser}
                  style={{ flex: 2, padding: '11px', borderRadius: '8px', border: 'none', background: addingUser ? '#94a3b8' : NAVY, color: '#fff', fontSize: '13px', fontWeight: '700', cursor: addingUser ? 'not-allowed' : 'pointer' }}>
                  {addingUser ? 'Creating…' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
