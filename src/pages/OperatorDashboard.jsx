import { useState, useEffect, useRef } from 'react'
import { ref, onValue, set, update } from 'firebase/database'
import { rtdb } from '../firebase/config'
import { Link } from 'react-router-dom'

const NAVY = '#0C2340'

/* ── Global styles + keyframes ───────────────────────────────────────────── */
const OP_CSS = `
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }

  @keyframes md-spin   { to { transform: rotate(360deg); } }
  @keyframes rotor-op  {
    0%,100% { opacity: 0.65; transform: scaleX(1); }
    50%     { opacity: 0.08; transform: scaleX(0.05); }
  }
  @keyframes skel-fade { 0%,100%{opacity:0.35} 50%{opacity:0.7} }
  @keyframes toast-in  { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
  @keyframes pulse-dot { 0%,100%{opacity:1} 50%{opacity:0.3} }

  .drone-card  { transition: box-shadow 0.2s, border-color 0.2s; }
  .drone-card:hover  { box-shadow: 0 10px 36px rgba(12,35,64,0.16) !important; }

  .inc-row { transition: background 0.15s; cursor: pointer; }
  .std-row { transition: background 0.15s; cursor: pointer; }

  .dispatch-btn-active:hover { background: #15803d !important; }
  .recall-btn:hover          { background: #b91c1c !important; }
  .assign-btn:hover          { background: #1d4ed8 !important; }

  @media (max-width: 1280px) {
    .fleet-grid { grid-template-columns: repeat(3, 1fr) !important; }
  }
  @media (max-width: 960px) {
    .fleet-grid      { grid-template-columns: repeat(2, 1fr) !important; }
    .dispatch-cols   { flex-direction: column !important; }
    .metrics-row     { flex-wrap: wrap !important; }
    .metric-card     { min-width: 180px !important; flex: 1 1 180px !important; }
  }
  @media (max-width: 600px) {
    .fleet-grid { grid-template-columns: 1fr !important; }
  }
`

/* ── Status config ───────────────────────────────────────────────────────── */
const STATUS = {
  'En Route':  { bg: '#dbeafe', color: '#1d4ed8', dot: '#3b82f6', card: '#f5f9ff' },
  'Standby':   { bg: '#dcfce7', color: '#166534', dot: '#22c55e', card: '#f7fdf8' },
  'Returning': { bg: '#ffedd5', color: '#c2410c', dot: '#f97316', card: '#fffaf5' },
  'Charging':  { bg: '#fee2e2', color: '#dc2626', dot: '#ef4444', card: '#fff8f8' },
}

/* ── Helpers ─────────────────────────────────────────────────────────────── */
function normalizeStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/_/g, ' ')
  if (s.includes('en route') || s.includes('enroute') || s.includes('active') || s.includes('dispatch')) return 'En Route'
  if (s.includes('return'))                                                                               return 'Returning'
  if (s.includes('charg') || s.includes('maintenance'))                                                   return 'Charging'
  return 'Standby'
}

function cap(str) { return (str || '').replace(/\b\w/g, c => c.toUpperCase()) }

function normalizeDrone(key, d) {
  return {
    key,
    displayId:  d.displayId  || d.droneId    || d.unitId   || d.id            || key,
    status:     normalizeStatus(d.status),
    battery:    d.battery    ?? d.batteryPct ?? d.battery_pct ?? 0,
    mission:    d.currentMission || d.mission || d.incidentId || d.assignedTo || null,
    speed:      d.speed      ?? d.speedKmh   ?? d.speed_kmh   ?? 0,
    altitude:   d.altitude   ?? d.altitudeM  ?? d.altitude_m  ?? 0,
    eta:        d.etaSeconds ?? d.eta_seconds ?? d.eta         ?? null,
    hub:        d.hub        || d.base || d.homeBase || 'Bukit Jalil Hub',
  }
}

function normalizeIncident(key, i) {
  const s = (i.status || '').toLowerCase().replace(/_/g, ' ')
  let status = 'Active'
  if (s.includes('dispatch') || s.includes('en route')) status = 'Dispatched'
  else if (s === 'resolved' || s === 'closed')           status = 'Resolved'
  else if (s.includes('review') || s.includes('doc'))    status = 'Reviewing'
  return {
    key,
    id:             i.id || key,
    classification: cap(i.classification || i.type || ''),
    severity:       cap(i.severity || ''),
    location:       i.location || '',
    status,
    time:           i.time || '',
    droneId:        i.droneId || i.drone || '',
  }
}

const batColor = pct => pct >= 60 ? '#22c55e' : pct >= 30 ? '#f59e0b' : '#ef4444'

/* ── Hooks ───────────────────────────────────────────────────────────────── */
function useRTDB(path) {
  const [data, setData]     = useState(undefined)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    setData(undefined); setLoading(true)
    const tid = setTimeout(() => { setData(null); setLoading(false) }, 8000)
    const unsub = onValue(
      ref(rtdb, path),
      snap => { clearTimeout(tid); setData(snap.val()); setLoading(false) },
      err  => { clearTimeout(tid); console.error('[RTDB]', path, err.message); setData(null); setLoading(false) }
    )
    return () => { clearTimeout(tid); unsub() }
  }, [path])
  return { data: data === undefined ? null : data, loading }
}

function useCountdown(seconds) {
  const [rem, setRem] = useState(seconds ?? 0)
  const prev = useRef(seconds)
  useEffect(() => {
    if (seconds != null && seconds !== prev.current) { setRem(seconds); prev.current = seconds }
  }, [seconds])
  useEffect(() => {
    const id = setInterval(() => setRem(s => s > 0 ? s - 1 : 0), 1000)
    return () => clearInterval(id)
  }, [])
  return `${String(Math.floor(rem / 60)).padStart(2, '0')}:${String(rem % 60).padStart(2, '0')}`
}

function useClock() {
  const [t, setT] = useState(new Date())
  useEffect(() => { const id = setInterval(() => setT(new Date()), 1000); return () => clearInterval(id) }, [])
  return t.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

/* ── Drone SVG icon ──────────────────────────────────────────────────────── */
function DroneIcon({ status, size = 72 }) {
  const flying = status === 'En Route'
  const c = { 'En Route': '#3b82f6', 'Standby': '#22c55e', 'Returning': '#f97316', 'Charging': '#ef4444' }[status] || '#6b7a99'
  const pts = [[16,16],[64,16],[16,64],[64,64]]
  return (
    <svg width={size} height={size} viewBox="0 0 80 80">
      {/* Arms */}
      {[[40,40,16,16],[40,40,64,16],[40,40,16,64],[40,40,64,64]].map(([x1,y1,x2,y2],i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#cbd5e1" strokeWidth="4" strokeLinecap="round"/>
      ))}
      {/* Rotors */}
      {pts.map(([cx,cy],i) => (
        <ellipse key={i} cx={cx} cy={cy} rx="13" ry="4"
          fill={`${c}22`} stroke={c} strokeWidth="1.5"
          style={flying ? {
            animation: `rotor-op 0.36s linear infinite`,
            animationDelay: `${i * 0.06}s`,
            transformOrigin: `${cx}px ${cy}px`,
          } : {}}
        />
      ))}
      {/* Body */}
      <rect x="28" y="28" width="24" height="24" rx="6" fill={c}/>
      {status === 'Charging' ? (
        <text x="40" y="44.5" textAnchor="middle" fill="white" fontSize="13" fontWeight="bold">⚡</text>
      ) : (
        <>
          <rect x="37.5" y="31" width="5" height="18" rx="1.5" fill="white" opacity="0.9"/>
          <rect x="31"   y="37.5" width="18" height="5" rx="1.5" fill="white" opacity="0.9"/>
        </>
      )}
    </svg>
  )
}

/* ── Drone Fleet Card ─────────────────────────────────────────────────────── */
function DroneCard({ drone, activeIncidents, onRecall, onAssign }) {
  const [showAssign, setShowAssign] = useState(false)
  const [selMission, setSelMission] = useState('')
  const [saving, setSaving]         = useState(false)
  const eta = useCountdown(drone.status === 'En Route' && drone.eta != null ? drone.eta : 0)
  const ss  = STATUS[drone.status] || STATUS['Standby']
  const bat = drone.battery
  const flying = drone.status === 'En Route' || drone.status === 'Returning'

  async function doRecall() {
    setSaving(true); try { await onRecall(drone.key) } finally { setSaving(false) }
  }
  async function doAssign() {
    if (!selMission) return
    setSaving(true)
    try { await onAssign(drone.key, selMission); setShowAssign(false); setSelMission('') }
    finally { setSaving(false) }
  }

  return (
    <div className="drone-card" style={{
      background: ss.card, borderRadius: '12px', padding: '18px',
      border: `1px solid ${flying ? ss.dot + '50' : '#e2e8f0'}`,
      boxShadow: '0 2px 8px rgba(12,35,64,0.07)',
      display: 'flex', flexDirection: 'column', gap: '12px', position: 'relative',
    }}>
      {/* Header row: ID + status + drone icon */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '13px', fontWeight: '800', color: NAVY, fontFamily: 'monospace', marginBottom: '5px', letterSpacing: '0.3px' }}>
            {drone.displayId}
          </div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', background: ss.bg, borderRadius: '20px', padding: '3px 9px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: ss.dot, flexShrink: 0,
              animation: flying ? 'pulse-dot 1.2s ease-in-out infinite' : 'none' }}/>
            <span style={{ fontSize: '10px', fontWeight: '700', color: ss.color }}>{drone.status}</span>
          </div>
        </div>
        <DroneIcon status={drone.status} size={68}/>
      </div>

      {/* Battery */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
          <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>Battery</span>
          <span style={{ fontSize: '10px', fontWeight: '700', color: batColor(bat) }}>{bat}%</span>
        </div>
        <div style={{ height: '6px', background: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${bat}%`, background: batColor(bat), borderRadius: '3px', transition: 'width 0.5s ease' }}/>
        </div>
      </div>

      {/* Mission */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase' }}>Mission</span>
        <span style={{ fontSize: '12px', fontWeight: '700', color: drone.mission ? '#1d4ed8' : '#94a3b8',
          maxWidth: '140px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textAlign: 'right' }}>
          {drone.mission ? `📋 ${drone.mission}` : '✓ Available'}
        </span>
      </div>

      {/* Flight stats / docked state */}
      {flying ? (
        <div style={{ display: 'flex', gap: '6px' }}>
          {[
            { v: drone.speed    || '—', u: 'km/h'  },
            { v: drone.altitude || '—', u: 'm AGL'  },
            ...(drone.mission ? [{ v: eta, u: 'ETA', blue: true }] : []),
          ].map(({ v, u, blue }) => (
            <div key={u} style={{
              flex: 1, background: blue ? '#eff6ff' : 'rgba(0,0,0,0.04)',
              borderRadius: '7px', padding: '8px 6px', textAlign: 'center',
            }}>
              <div style={{ fontSize: '13px', fontWeight: '800', color: blue ? '#1d4ed8' : NAVY, fontFamily: 'monospace' }}>{v}</div>
              <div style={{ fontSize: '9px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.3px', marginTop: '2px' }}>{u}</div>
            </div>
          ))}
        </div>
      ) : (
        <div style={{ background: 'rgba(0,0,0,0.04)', borderRadius: '7px', padding: '9px 12px', fontSize: '11px', color: '#6b7a99', fontWeight: '500', textAlign: 'center' }}>
          {drone.status === 'Charging' ? '⚡ Charging at ' + drone.hub : '🏠 Docked — ' + drone.hub}
        </div>
      )}

      {/* Action buttons */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
        {/* Standby: Assign Mission */}
        {drone.status === 'Standby' && (
          <div style={{ position: 'relative' }}>
            <button className="assign-btn"
              onClick={() => setShowAssign(v => !v)}
              disabled={saving || activeIncidents.length === 0}
              style={{
                width: '100%', padding: '8px', borderRadius: '7px', border: 'none',
                background: activeIncidents.length === 0 ? '#e2e8f0' : '#2563eb',
                color: activeIncidents.length === 0 ? '#94a3b8' : '#fff',
                fontSize: '12px', fontWeight: '700',
                cursor: activeIncidents.length === 0 ? 'not-allowed' : 'pointer',
              }}>
              {activeIncidents.length === 0 ? 'No Active Incidents' : '📋 Assign Mission ▾'}
            </button>

            {showAssign && (
              <div style={{
                position: 'absolute', bottom: 'calc(100% + 5px)', left: 0, right: 0,
                background: '#fff', borderRadius: '9px', border: '1px solid #e2e8f0',
                boxShadow: '0 10px 32px rgba(12,35,64,0.18)', zIndex: 60, padding: '10px',
              }}>
                <p style={{ margin: '0 0 8px', fontSize: '10px', color: '#6b7a99', fontWeight: '700', textTransform: 'uppercase' }}>
                  Select Incident
                </p>
                <select value={selMission} onChange={e => setSelMission(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', border: '1.5px solid #e2e8f0', borderRadius: '7px', fontSize: '12px', color: NAVY, background: '#f8fafd', outline: 'none', marginBottom: '8px' }}>
                  <option value="">Choose incident…</option>
                  {activeIncidents.map(i => (
                    <option key={i.key} value={i.key}>{i.id} — {i.classification} · {i.location}</option>
                  ))}
                </select>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button onClick={() => { setShowAssign(false); setSelMission('') }}
                    style={{ flex: 1, padding: '7px', borderRadius: '6px', border: '1px solid #e2e8f0', background: '#fff', fontSize: '11px', cursor: 'pointer', color: '#475569', fontWeight: '600' }}>
                    Cancel
                  </button>
                  <button onClick={doAssign} disabled={!selMission || saving}
                    style={{ flex: 1, padding: '7px', borderRadius: '6px', border: 'none',
                      background: selMission ? NAVY : '#e2e8f0',
                      color: selMission ? '#fff' : '#94a3b8',
                      fontSize: '11px', fontWeight: '700', cursor: selMission ? 'pointer' : 'not-allowed' }}>
                    {saving ? '…' : '🚁 Dispatch'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* En Route: Recall */}
        {drone.status === 'En Route' && (
          <button className="recall-btn" onClick={doRecall} disabled={saving}
            style={{ width: '100%', padding: '8px', borderRadius: '7px', border: 'none',
              background: saving ? '#fca5a5' : '#dc2626', color: '#fff',
              fontSize: '12px', fontWeight: '700', cursor: saving ? 'not-allowed' : 'pointer' }}>
            {saving ? 'Recalling…' : '⬅ Recall Drone'}
          </button>
        )}

        {/* Returning: indicator only */}
        {drone.status === 'Returning' && (
          <div style={{ textAlign: 'center', fontSize: '11px', color: '#c2410c', fontWeight: '600', padding: '6px', background: '#fff7ed', borderRadius: '7px' }}>
            ↩ Returning to {drone.hub}
          </div>
        )}

        {/* Charging: no actions */}
        {drone.status === 'Charging' && (
          <div style={{ textAlign: 'center', fontSize: '11px', color: '#94a3b8', padding: '6px' }}>
            Available after charging
          </div>
        )}
      </div>
    </div>
  )
}

/* ── Severity + status pills ─────────────────────────────────────────────── */
const SEV_STYLE = {
  Critical: { color: '#b91c1c', background: '#fee2e2' },
  High:     { color: '#c2410c', background: '#ffedd5' },
  Medium:   { color: '#92400e', background: '#fef3c7' },
  Low:      { color: '#065f46', background: '#d1fae5' },
}
const STAT_STYLE = {
  Dispatched: { color: '#1d4ed8', background: '#dbeafe' },
  Resolved:   { color: '#166534', background: '#dcfce7' },
  Reviewing:  { color: '#7c3aed', background: '#ede9fe' },
  Active:     { color: '#92400e', background: '#fef3c7' },
}

/* ── OperatorDashboard ────────────────────────────────────────────────────── */
export default function OperatorDashboard() {
  const clock = useClock()
  const today = new Date().toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  const { data: dronesRaw,    loading: dronesLoad   } = useRTDB('/drones')
  const { data: incidentsRaw, loading: incLoad      } = useRTDB('/incidents')

  const drones    = dronesRaw    ? Object.entries(dronesRaw).map(([k,v])    => normalizeDrone(k, v))    : []
  const incidents = incidentsRaw ? Object.entries(incidentsRaw).map(([k,v]) => normalizeIncident(k, v)) : []

  const activeIncidents  = incidents.filter(i => i.status === 'Active' || i.status === 'Reviewing')
  const standbyDrones    = drones.filter(d => d.status === 'Standby')
  const recentDispatches = incidents
    .filter(i => i.status === 'Dispatched' || i.status === 'Resolved')
    .sort((a, b) => (b.time || '').localeCompare(a.time || ''))
    .slice(0, 6)

  // Dispatch panel state
  const [selIncident, setSelIncident] = useState(null)
  const [selDrone,    setSelDrone]    = useState(null)
  const [dispatching, setDispatching] = useState(false)
  const [toast, setToast] = useState(null)

  function showToast(msg, type = 'success') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 4000)
  }

  // Metrics
  const metrics = [
    { label: 'Total Drones', value: drones.length,                                        icon: '🚁', color: '#6366f1', bg: '#eef2ff', border: '#a5b4fc' },
    { label: 'En Route',     value: drones.filter(d => d.status === 'En Route').length,   icon: '↗',  color: '#2563eb', bg: '#dbeafe', border: '#93c5fd' },
    { label: 'Standby',      value: drones.filter(d => d.status === 'Standby').length,    icon: '●',  color: '#16a34a', bg: '#dcfce7', border: '#86efac' },
    { label: 'Charging',     value: drones.filter(d => d.status === 'Charging').length,   icon: '⚡', color: '#dc2626', bg: '#fee2e2', border: '#fca5a5' },
  ]

  // Firebase write handlers
  async function handleRecall(droneKey) {
    try {
      await set(ref(rtdb, `/drones/${droneKey}/status`), 'returning')
      showToast('Drone recalled — returning to hub')
    } catch (e) { showToast('Recall failed: ' + e.message, 'error') }
  }

  async function handleAssignFromCard(droneKey, incidentKey) {
    const inc = incidents.find(i => i.key === incidentKey)
    try {
      await update(ref(rtdb, `/drones/${droneKey}`),      { status: 'enroute', currentMission: incidentKey })
      await update(ref(rtdb, `/incidents/${incidentKey}`), { droneId: droneKey, status: 'dispatched' })
      showToast(`Drone assigned to ${inc?.location || incidentKey}`)
    } catch (e) { showToast('Assignment failed: ' + e.message, 'error') }
  }

  async function handleDispatch() {
    if (!selIncident || !selDrone || dispatching) return
    setDispatching(true)
    const inc   = incidents.find(i => i.key === selIncident)
    const drone = drones.find(d => d.key === selDrone)
    try {
      await update(ref(rtdb, `/incidents/${selIncident}`), { droneId: selDrone,   status: 'dispatched' })
      await update(ref(rtdb, `/drones/${selDrone}`),       { status: 'enroute',   currentMission: selIncident })
      showToast(`${drone?.displayId} dispatched to ${inc?.location || selIncident}`)
      setSelIncident(null); setSelDrone(null)
    } catch (e) { showToast('Dispatch failed: ' + e.message, 'error') }
    finally { setDispatching(false) }
  }

  const canDispatch = selIncident && selDrone && !dispatching

  return (
    <>
      <style>{OP_CSS}</style>

      {/* ── Navbar ──────────────────────────────────────────────────────── */}
      <nav style={{
        background: NAVY, padding: '0 28px', height: '60px',
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        boxShadow: '0 2px 12px rgba(0,0,0,0.25)', position: 'sticky', top: 0, zIndex: 100,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <Link to="/" style={{
            width: '32px', height: '32px', borderRadius: '8px', background: '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '16px', fontWeight: '900', color: NAVY, flexShrink: 0,
          }}>+</Link>
          <span style={{ color: '#fff', fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' }}>MediTriage</span>
          <div style={{ width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)', margin: '0 4px' }}/>
          <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px' }}>Operator View</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          {/* Live en-route pill */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: '#f59e0b', borderRadius: '20px', padding: '4px 12px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fff', display: 'inline-block', animation: 'pulse-dot 1.2s ease-in-out infinite' }}/>
            <span style={{ color: '#fff', fontSize: '12px', fontWeight: '700' }}>
              {dronesLoad ? '—' : `${drones.filter(d => d.status === 'En Route').length}`} En Route
            </span>
          </div>

          {/* Clock */}
          <div style={{ background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '5px 14px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
            <span style={{ color: '#fff', fontSize: '14px', fontWeight: '700', fontFamily: 'monospace', letterSpacing: '1px' }}>{clock}</span>
            <span style={{ color: '#94a3b8', fontSize: '10px' }}>{today}</span>
          </div>

          {/* Operator badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '34px', height: '34px', borderRadius: '50%', background: 'linear-gradient(135deg, #f59e0b, #f97316)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '13px', fontWeight: '700' }}>OP</div>
            <div>
              <div style={{ color: '#fff', fontSize: '13px', fontWeight: '600' }}>Demo Operator</div>
              <div style={{ color: '#94a3b8', fontSize: '10px' }}>Fleet Operator</div>
            </div>
          </div>
        </div>
      </nav>

      <div style={{ minHeight: '100vh', background: '#f0f4f8', padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '24px' }}>

        {/* ── Section 1: Metrics Bar ───────────────────────────────────── */}
        <div className="metrics-row" style={{ display: 'flex', gap: '16px' }}>
          {metrics.map(m => (
            <div key={m.label} className="metric-card" style={{
              flex: 1, background: '#fff', borderRadius: '10px', padding: '18px 20px',
              borderLeft: `4px solid ${m.border}`,
              boxShadow: '0 1px 6px rgba(12,35,64,0.08)',
              display: 'flex', alignItems: 'flex-start', gap: '14px',
            }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', background: m.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px', flexShrink: 0 }}>
                {m.icon}
              </div>
              <div>
                <div style={{ fontSize: '11px', color: '#6b7a99', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{m.label}</div>
                <div style={{ fontSize: '36px', fontWeight: '900', color: m.color, lineHeight: 1, marginTop: '2px', fontVariantNumeric: 'tabular-nums' }}>
                  {dronesLoad ? '—' : m.value}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* ── Section 2: Drone Fleet Grid ─────────────────────────────── */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: '#6b7a99', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Drone Fleet</span>
              {!dronesLoad && (
                <span style={{ fontSize: '10px', fontWeight: '700', color: '#fff', background: NAVY, padding: '2px 9px', borderRadius: '10px' }}>
                  {drones.length} units
                </span>
              )}
            </div>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Assign missions or recall drones directly from cards</span>
          </div>

          {dronesLoad ? (
            <div className="fleet-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
              {[1,2,3,4].map(i => (
                <div key={i} style={{ background: '#fff', borderRadius: '12px', height: '280px', border: '1px solid #e2e8f0', animation: `skel-fade 1.4s ease-in-out infinite`, animationDelay: `${i * 0.12}s` }}/>
              ))}
            </div>
          ) : drones.length === 0 ? (
            <div style={{ background: '#fff', borderRadius: '12px', padding: '48px', textAlign: 'center', color: '#94a3b8', fontSize: '14px', border: '1px solid #e2e8f0' }}>
              No drone data found in Firebase /drones
            </div>
          ) : (
            <div className="fleet-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
              {drones.map(drone => (
                <DroneCard key={drone.key} drone={drone} activeIncidents={activeIncidents}
                  onRecall={handleRecall} onAssign={handleAssignFromCard}/>
              ))}
            </div>
          )}
        </div>

        {/* ── Section 3: Dispatch Control Panel ───────────────────────── */}
        <div style={{ background: '#fff', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(12,35,64,0.08)', border: '1px solid #e2e8f0' }}>
          {/* Panel header */}
          <div style={{ background: NAVY, padding: '14px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ fontSize: '14px', fontWeight: '700', color: '#fff', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Dispatch Control
              </span>
              <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                Select an incident + a drone, then dispatch
              </span>
            </div>
            {canDispatch && (
              <span style={{ fontSize: '11px', color: '#86efac', fontWeight: '700' }}>● Ready to dispatch</span>
            )}
          </div>

          <div className="dispatch-cols" style={{ display: 'flex' }}>
            {/* Left: Active Incidents */}
            <div style={{ flex: 1, padding: '18px', borderRight: '1px solid #e2e8f0', minHeight: '260px' }}>
              <p style={{ margin: '0 0 12px', fontSize: '11px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Active Incidents ({activeIncidents.length})
              </p>
              {incLoad ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '32px 0', fontSize: '12px' }}>Loading incidents…</div>
              ) : activeIncidents.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '32px 0', fontSize: '13px' }}>✓ No active incidents</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {activeIncidents.map(i => {
                    const sel = selIncident === i.key
                    return (
                      <div key={i.key} className="inc-row"
                        onClick={() => setSelIncident(sel ? null : i.key)}
                        style={{
                          padding: '11px 13px', borderRadius: '8px',
                          background: sel ? '#dbeafe' : '#f8fafd',
                          border: `${sel ? 2 : 1}px solid ${sel ? '#3b82f6' : '#e2e8f0'}`,
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        }}>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: '800', color: NAVY, fontFamily: 'monospace' }}>{i.id}</div>
                          <div style={{ fontSize: '11px', color: '#6b7a99', marginTop: '2px' }}>
                            {i.classification} · {i.location || '—'}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          {i.severity && (
                            <span style={{ fontSize: '10px', fontWeight: '700', padding: '2px 7px', borderRadius: '10px', ...SEV_STYLE[i.severity] || {} }}>
                              {i.severity}
                            </span>
                          )}
                          {sel && <span style={{ color: '#3b82f6', fontSize: '16px', fontWeight: '900' }}>✓</span>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            {/* Right: Standby Drones */}
            <div style={{ flex: 1, padding: '18px', minHeight: '260px' }}>
              <p style={{ margin: '0 0 12px', fontSize: '11px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Standby Drones ({standbyDrones.length})
              </p>
              {dronesLoad ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '32px 0', fontSize: '12px' }}>Loading drones…</div>
              ) : standbyDrones.length === 0 ? (
                <div style={{ textAlign: 'center', color: '#94a3b8', padding: '32px 0', fontSize: '13px' }}>No drones on standby</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {standbyDrones.map(d => {
                    const sel = selDrone === d.key
                    return (
                      <div key={d.key} className="std-row"
                        onClick={() => setSelDrone(sel ? null : d.key)}
                        style={{
                          padding: '11px 13px', borderRadius: '8px',
                          background: sel ? '#dcfce7' : '#f8fafd',
                          border: `${sel ? 2 : 1}px solid ${sel ? '#22c55e' : '#e2e8f0'}`,
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                        }}>
                        <div>
                          <div style={{ fontSize: '12px', fontWeight: '800', color: NAVY, fontFamily: 'monospace' }}>{d.displayId}</div>
                          <div style={{ fontSize: '11px', color: '#6b7a99', marginTop: '2px' }}>{d.hub}</div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '14px', fontWeight: '800', color: batColor(d.battery) }}>{d.battery}%</div>
                            <div style={{ fontSize: '9px', color: '#94a3b8', textTransform: 'uppercase' }}>battery</div>
                          </div>
                          {sel && <span style={{ color: '#22c55e', fontSize: '16px', fontWeight: '900' }}>✓</span>}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Dispatch footer */}
          <div style={{ padding: '14px 20px', borderTop: '1px solid #e2e8f0', background: '#f8fafd', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
            <div style={{ fontSize: '13px', color: '#475569' }}>
              {canDispatch ? (
                <>
                  Dispatch <strong style={{ color: NAVY }}>{drones.find(d => d.key === selDrone)?.displayId}</strong> →{' '}
                  <strong style={{ color: NAVY }}>{incidents.find(i => i.key === selIncident)?.location || selIncident}</strong>
                </>
              ) : (
                <span style={{ color: '#94a3b8' }}>
                  {!selIncident && !selDrone ? 'Select an incident and a drone to dispatch' :
                   !selIncident              ? 'Now select an active incident' :
                                              'Now select a standby drone'}
                </span>
              )}
            </div>
            <button className={canDispatch ? 'dispatch-btn-active' : ''} onClick={handleDispatch} disabled={!canDispatch}
              style={{
                padding: '12px 36px', borderRadius: '9px', border: 'none',
                fontSize: '14px', fontWeight: '800', letterSpacing: '0.5px', textTransform: 'uppercase',
                background: canDispatch ? '#16a34a' : '#e2e8f0',
                color: canDispatch ? '#fff' : '#94a3b8',
                cursor: canDispatch ? 'pointer' : 'not-allowed',
                transition: 'background 0.18s',
              }}>
              🚁 {dispatching ? 'Dispatching…' : 'Dispatch Drone'}
            </button>
          </div>
        </div>

        {/* ── Section 4: Recent Dispatches Log ────────────────────────── */}
        <div style={{ background: '#fff', borderRadius: '12px', overflow: 'hidden', boxShadow: '0 2px 10px rgba(12,35,64,0.08)', border: '1px solid #e2e8f0' }}>
          <div style={{ background: NAVY, padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '14px', fontWeight: '700', color: '#fff', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Recent Dispatches</span>
            <span style={{ fontSize: '11px', color: '#94a3b8' }}>Last 6 actions • Live from Firebase</span>
          </div>

          {incLoad ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>Loading dispatch log…</div>
          ) : recentDispatches.length === 0 ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>No dispatch records yet</div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr>
                  {['Time', 'Incident ID', 'Drone', 'Classification', 'Location', 'Status'].map(h => (
                    <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: '10px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e8ecf4', background: '#f8fafd', whiteSpace: 'nowrap' }}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {recentDispatches.map((row, idx) => (
                  <tr key={row.key} style={{ background: idx % 2 === 0 ? 'transparent' : '#fafbfd' }}>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: '#475569', borderBottom: '1px solid #f1f5f9', fontFamily: 'monospace' }}>{row.time || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', fontWeight: '800', color: NAVY, borderBottom: '1px solid #f1f5f9', fontFamily: 'monospace' }}>{row.id}</td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: '#475569', borderBottom: '1px solid #f1f5f9', fontFamily: 'monospace' }}>{row.droneId || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9' }}>{row.classification || '—'}</td>
                    <td style={{ padding: '12px 16px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', maxWidth: '180px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{row.location || '—'}</td>
                    <td style={{ padding: '12px 16px', borderBottom: '1px solid #f1f5f9' }}>
                      <span style={{ fontSize: '10px', fontWeight: '700', padding: '3px 9px', borderRadius: '10px', ...STAT_STYLE[row.status] || {} }}>
                        {row.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── Toast ───────────────────────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '28px', right: '28px', zIndex: 9999,
          background: toast.type === 'error' ? '#991b1b' : '#166534',
          color: '#fff', padding: '13px 22px', borderRadius: '10px',
          boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
          fontSize: '13px', fontWeight: '600',
          display: 'flex', alignItems: 'center', gap: '10px',
          maxWidth: '380px', lineHeight: '1.4',
          animation: 'toast-in 0.25s ease',
        }}>
          <span style={{ fontSize: '16px' }}>{toast.type === 'error' ? '✕' : '✓'}</span>
          {toast.msg}
        </div>
      )}
    </>
  )
}
