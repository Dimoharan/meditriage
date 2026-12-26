import { useState, useEffect } from 'react'
import { ref as dbRef, onValue } from 'firebase/database'
import { rtdb } from '../firebase/config'
import { startPolling } from '../services/triageService'
import CallPanel from '../components/CallPanel'
import AIResultPanel from '../components/AIResultPanel'
import DronePanel from '../components/DronePanel'
import IncidentQueue from '../components/IncidentQueue'
import DroneFleetPanel from '../components/DroneFleetPanel'

const NAVY = '#0C2340'

/* ── Firebase hook ────────────────────────────────────────────────────────── */
function useRTDB(path) {
  const [data,    setData]    = useState(undefined)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Reset to loading whenever path changes so panels show spinner on switch
    setData(undefined)
    setLoading(true)
    console.log(`[RTDB] Attaching listener → ${path}`)

    const timeoutId = setTimeout(() => {
      console.warn(`[RTDB] Timeout (8 s) for "${path}" — falling back to mock data.`)
      setData(null)
      setLoading(false)
    }, 8000)

    const unsub = onValue(
      dbRef(rtdb, path),
      (snap) => {
        clearTimeout(timeoutId)
        const val = snap.val()
        console.log(`[RTDB] ✓ Data received for "${path}":`, val)
        setData(val)
        setLoading(false)
      },
      (err) => {
        clearTimeout(timeoutId)
        console.error(`[RTDB] ✗ Error for "${path}": [${err.code}] ${err.message}`)
        setData(null)
        setLoading(false)
      },
    )

    return () => {
      clearTimeout(timeoutId)
      unsub()
    }
  }, [path])

  return { data: data === undefined ? null : data, loading }
}

/* ── Helpers ──────────────────────────────────────────────────────────────── */
function capitalizeWords(str) {
  return (str || '').replace(/\b\w/g, c => c.toUpperCase())
}

function mapStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/_/g, ' ')
  if (s.includes('dispatch') || s === 'active')    return 'Drone Dispatched'
  if (s.includes('review')   || s.includes('doc')) return 'Doctor Reviewing'
  if (s === 'resolved'       || s === 'closed')    return 'Resolved'
  return capitalizeWords(raw)
}

/* ── Normalizers ──────────────────────────────────────────────────────────── */
function normalizeIncidents(raw) {
  if (!raw) return null
  return Object.entries(raw)
    .map(([key, val]) => ({
      id:             val.id             || key,
      time:           val.time           || '',
      classification: capitalizeWords(val.classification || val.type || ''),
      severity:       capitalizeWords(val.severity       || ''),
      location:       val.location       || '',
      drone:          val.drone          || val.droneId  || val.droneAssigned || '',
      status:         mapStatus(val.status || ''),
    }))
    .sort((a, b) => (b.time || '').localeCompare(a.time || ''))
}

function normalizeCallData(raw, incident = null) {
  if (!raw && !incident) return null
  return {
    caller:     raw?.callerId    || raw?.caller         || incident?.callerName || '',
    phone:      raw?.phone       || raw?.phoneNumber    || incident?.phone      || '',
    location:   raw?.location    || raw?.callerLocation || incident?.location   || '',
    callId:     raw?.callId      || raw?.id             || 'INC-001',
    duration:   raw?.duration    || raw?.callDuration   || '00:00:00',
    transcript: raw?.messages    || raw?.transcript     || {},
  }
}

function normalizeDroneData(raw, incident = null) {
  if (!raw) return null

  let payload = null
  if (raw.payload) {
    const items = Object.values(raw.payload).map(item => ({
      name:   item.name   || item.itemName || item.item  || item.description || item.label || '',
      status: item.status || (item.loaded === true || item.isLoaded === true ? 'Loaded' : 'Loaded'),
      icon:   item.icon   || '📦',
    }))
    payload = items.every(i => i.name) ? items : null
  }

  const hub  = raw.hub || raw.base || raw.homeBase || raw.baseLocation || 'Bukit Jalil Hub'
  const dest = incident?.location || ''

  return {
    displayId:  raw.displayId  || raw.droneId    || raw.unitId       || raw.id            || 'MT-DRONE-04',
    status:    (raw.status     || 'EN ROUTE').toUpperCase().replace(/_/g, ' '),
    etaSeconds: raw.etaSeconds ?? raw.eta_seconds ?? raw.etaSecs     ?? raw.eta           ?? 312,
    hub,
    speed:      raw.speed      ?? raw.speedKmh    ?? raw.speed_kmh   ?? 72,
    altitude:   raw.altitude   ?? raw.altitudeM   ?? raw.altitude_m  ?? 85,
    distanceKm: raw.distanceKm ?? raw.distance_km ?? raw.distance    ?? 3.8,
    battery:    raw.battery    ?? raw.batteryPct  ?? raw.battery_pct ?? 78,
    route:      raw.route      || raw.routeDescription || (dest ? `${hub} → ${dest}` : ''),
    location:   raw.location   || raw.currentLocation || raw.position || raw.lastLocation || dest || '',
    streamUrl:  raw.streamUrl  || raw.stream_url || raw.videoUrl || raw.cameraUrl || raw.feedUrl || raw.cameraStream || raw.liveStream || '',
    payload,
  }
}

/* ── Live clock ───────────────────────────────────────────────────────────── */
function useClock() {
  const [time, setTime] = useState(new Date())
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(id)
  }, [])
  return time.toLocaleTimeString('en-MY', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })
}

/* ── Static metric cards ──────────────────────────────────────────────────── */
const STATIC_METRICS = [
  { label: 'Active Calls',      value: '3',      sub: '+1 in last 10 min',   icon: '📞', accent: '#ef4444', bg: '#fef2f2', border: '#fca5a5' },
  { label: 'Drones En Route',   value: '2',      sub: '1 returning to base', icon: '🚁', accent: '#f59e0b', bg: '#fffbeb', border: '#fcd34d' },
  { label: 'Avg Response Time', value: '4m 22s', sub: '↓ 12s vs yesterday',  icon: '⏱', accent: '#10b981', bg: '#ecfdf5', border: '#6ee7b7' },
]

/* ── Styles ───────────────────────────────────────────────────────────────── */
const s = {
  page:    { minHeight: '100vh', background: '#f0f4f8', display: 'flex', flexDirection: 'column' },
  navbar:  { background: NAVY, padding: '0 28px', height: '60px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', boxShadow: '0 2px 12px rgba(0,0,0,0.25)', flexShrink: 0 },
  navLeft: { display: 'flex', alignItems: 'center', gap: '10px' },
  logoBox: { width: '32px', height: '32px', borderRadius: '8px', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: '900', color: NAVY },
  logoText: { color: '#fff', fontSize: '20px', fontWeight: '800', letterSpacing: '-0.5px' },
  divider:  { width: '1px', height: '20px', background: 'rgba(255,255,255,0.2)', margin: '0 4px' },
  navRole:  { color: '#94a3b8', fontSize: '12px', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px' },
  navRight: { display: 'flex', alignItems: 'center', gap: '20px' },
  alertPill: { display: 'flex', alignItems: 'center', gap: '6px', background: '#ef4444', borderRadius: '20px', padding: '4px 12px' },
  alertDot:  { width: '6px', height: '6px', borderRadius: '50%', background: '#fff', display: 'inline-block' },
  alertText: { color: '#fff', fontSize: '12px', fontWeight: '700' },
  clockBox:  { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: '8px', padding: '5px 14px', display: 'flex', flexDirection: 'column', alignItems: 'flex-end' },
  clockTime: { color: '#fff', fontSize: '14px', fontWeight: '700', fontFamily: 'monospace', letterSpacing: '1px' },
  clockDate: { color: '#94a3b8', fontSize: '10px' },
  doctorBadge:  { display: 'flex', alignItems: 'center', gap: '8px' },
  doctorAvatar: { width: '34px', height: '34px', borderRadius: '50%', background: 'linear-gradient(135deg, #3b82f6, #6366f1)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '13px', fontWeight: '700' },
  doctorInfo:   { display: 'flex', flexDirection: 'column' },
  doctorName:   { color: '#fff', fontSize: '13px', fontWeight: '600' },
  doctorSub:    { color: '#94a3b8', fontSize: '10px' },
  content:    { padding: '24px 28px', display: 'flex', flexDirection: 'column', gap: '20px', flex: 1 },
  metricsRow: { display: 'flex', gap: '16px' },
  metricCard: (bg, border) => ({ flex: 1, background: '#fff', borderRadius: '10px', padding: '18px 20px', boxShadow: '0 1px 6px rgba(12,35,64,0.08)', borderLeft: `4px solid ${border}`, display: 'flex', alignItems: 'flex-start', gap: '14px' }),
  metricIcon: (bg) => ({ width: '44px', height: '44px', borderRadius: '10px', background: bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px', flexShrink: 0 }),
  metricBody:  { display: 'flex', flexDirection: 'column', gap: '2px' },
  metricLabel: { fontSize: '11px', color: '#6b7a99', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px' },
  metricValue: (accent) => ({ fontSize: '24px', fontWeight: '800', color: accent, lineHeight: 1 }),
  metricSub:   { fontSize: '11px', color: '#94a3b8', marginTop: '2px' },
  panelHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' },
  panelLabel:  { fontSize: '11px', color: '#6b7a99', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' },
  panelAction: (active) => ({
    fontSize: '11px', color: active ? '#2563eb' : '#94a3b8',
    fontWeight: '600', cursor: active ? 'pointer' : 'default', userSelect: 'none',
  }),
  panelsRow: { display: 'flex', gap: '16px', alignItems: 'stretch' },
}

export default function DoctorDashboard() {
  const clock = useClock()
  const today = new Date().toLocaleDateString('en-MY', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

  // ── Incident switcher + drone selector state ──────────────────────────
  // activeId defaults to 'INC-001' and only changes on explicit user action
  const [activeId,         setActiveId]         = useState('INC-001')
  const [selectedDroneKey, setSelectedDroneKey] = useState('DRONE-04')

  // ── Poll /latest_result for results pushed by the external model ────────
  useEffect(() => startPolling('INC-001'), [])

  // ── All incidents + full drone fleet (static listeners) ──────────────
  const { data: incidentsRaw,  loading: incLoading   } = useRTDB('/incidents')
  const { data: dronesAllRaw,  loading: dronesAllLoad } = useRTDB('/drones')

  // ── Derive incident list (for Switch button) ───────────────────────────
  const incidents       = normalizeIncidents(incidentsRaw)
  const activeIncidents = incidents ? incidents.filter(i => i.status !== 'Resolved') : []

  // ── Dynamic listeners — re-subscribe when active incident / selected drone changes ──
  const { data: aiData,   loading: aiLoading } = useRTDB(`/ai_results/${activeId}`)
  const { data: droneRaw, loading: droneLoad } = useRTDB(`/drones/${selectedDroneKey}`)
  const { data: callRaw,  loading: callLoad  } = useRTDB(`/calls/${activeId}`)

  // ── Normalize before passing to components ─────────────────────────────
  const currentIncident = incidentsRaw?.[activeId] || null
  const callData        = !callLoad  ? normalizeCallData(callRaw, currentIncident)  : null
  const droneData       = !droneLoad ? normalizeDroneData(droneRaw, currentIncident) : null

  const aiConf = aiData?.confidence ?? 87
  const metrics = [
    ...STATIC_METRICS,
    { label: 'AI Confidence', value: `${aiConf}%`, sub: 'Current active case', icon: '🧠', accent: '#6366f1', bg: '#eef2ff', border: '#a5b4fc' },
  ]

  // ── AI analysis toast ─────────────────────────────────────────────────
  const [toast, setToast] = useState(null)
  function showToast(msg, ok = true) {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 4500)
  }
  function handleAnalysisDone(success, errMsg) {
    if (success) showToast('AI analysis complete — Dashboard updated', true)
    else         showToast(errMsg ? `Error: ${errMsg}` : 'Model offline. Check API connection.', false)
  }

  const canSwitch = activeIncidents.length > 1
  function handleSwitch() {
    if (!canSwitch) return
    const idx  = activeIncidents.findIndex(i => i.id === activeId)
    const next = activeIncidents[(idx + 1) % activeIncidents.length]
    if (next) setActiveId(next.id)
  }

  // Fleet card click: switch DronePanel + optionally switch incident if drone has a mission
  function handleFleetCardClick(droneKey, missionId) {
    setSelectedDroneKey(droneKey)
    if (missionId) setActiveId(missionId)
  }

  return (
    <>
      <style>{`
        @keyframes md-spin    { to { transform: rotate(360deg); } }
        @keyframes dd-toast-in { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
      `}</style>

      <div style={s.page}>
        {/* ── Navbar ──────────────────────────────────────────────────────── */}
        <nav style={s.navbar}>
          <div style={s.navLeft}>
            <div style={s.logoBox}>+</div>
            <span style={s.logoText}>MediTriage</span>
            <div style={s.divider} />
            <span style={s.navRole}>Doctor View</span>
          </div>

          <div style={s.navRight}>
            <div style={s.alertPill}>
              <span style={s.alertDot} />
              <span style={s.alertText}>
                {incLoading
                  ? '… Active Alerts'
                  : `${activeIncidents.length} Active Alerts`}
              </span>
            </div>

            <div style={s.clockBox}>
              <span style={s.clockTime}>{clock}</span>
              <span style={s.clockDate}>{today}</span>
            </div>

            <div style={s.doctorBadge}>
              <div style={s.doctorAvatar}>DR</div>
              <div style={s.doctorInfo}>
                <span style={s.doctorName}>Demo Clinician</span>
                <span style={s.doctorSub}>Emergency Medicine</span>
              </div>
            </div>
          </div>
        </nav>

        {/* ── Main content ────────────────────────────────────────────────── */}
        <div style={s.content}>

          {/* Metric cards */}
          <div style={s.metricsRow}>
            {metrics.map((m) => (
              <div key={m.label} style={s.metricCard(m.bg, m.border)}>
                <div style={s.metricIcon(m.bg)}>{m.icon}</div>
                <div style={s.metricBody}>
                  <span style={s.metricLabel}>{m.label}</span>
                  <span style={s.metricValue(m.accent)}>{m.value}</span>
                  <span style={s.metricSub}>{m.sub}</span>
                </div>
              </div>
            ))}
          </div>

          {/* Three live panels */}
          <div>
            <div style={s.panelHeader}>
              <span style={s.panelLabel}>Live Incident — {activeId}</span>
              <span
                style={s.panelAction(canSwitch)}
                onClick={handleSwitch}
                title={canSwitch ? 'Cycle to next active incident' : 'Only one active incident'}
              >
                Switch Incident ({Math.max(activeIncidents.findIndex(i => i.id === activeId), 0) + 1}/{Math.max(activeIncidents.length, 1)}) ↕
              </span>
            </div>
            <div style={s.panelsRow}>
              <CallPanel     data={callData}  loading={callLoad}  incidentId={activeId} onAnalysisDone={handleAnalysisDone} />
              <AIResultPanel data={aiData}    loading={aiLoading} incidentId={activeId} />
              <DronePanel    data={droneData} loading={droneLoad} incidentId={activeId} />
            </div>
          </div>

          {/* Drone fleet overview */}
          <DroneFleetPanel
            dronesRaw={dronesAllRaw}
            loading={dronesAllLoad}
            selectedDroneKey={selectedDroneKey}
            onSelectDrone={handleFleetCardClick}
          />

          {/* Incident queue */}
          <IncidentQueue incidents={incidents} />

        </div>
      </div>
      {/* ── AI analysis toast ───────────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '28px', left: '50%', transform: 'translateX(-50%)',
          zIndex: 9999, background: toast.ok ? '#166534' : '#991b1b',
          color: '#fff', padding: '13px 24px', borderRadius: '10px',
          boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
          fontSize: '13px', fontWeight: '600',
          display: 'flex', alignItems: 'center', gap: '10px',
          animation: 'dd-toast-in 0.25s ease',
          whiteSpace: 'nowrap',
        }}>
          <span style={{ fontSize: '16px' }}>{toast.ok ? '✓' : '⚠'}</span>
          {toast.msg}
        </div>
      )}
    </>
  )
}
