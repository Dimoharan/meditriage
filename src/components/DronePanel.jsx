import { useState, useEffect, useRef } from 'react'
import { ref, onValue } from 'firebase/database'
import { rtdb } from '../firebase/config'

const NAVY = '#0C2340'

const MOCK_DRONE = {
  displayId:   'MT-DRONE-04',
  status:      'EN ROUTE',
  etaSeconds:  312,
  hub:         'Bukit Jalil Hub',
  speed:       72,
  altitude:    85,
  distanceKm:  3.8,
  battery:     78,
  route:       'Bukit Jalil → Demo Zone A',
}

const MOCK_PAYLOAD = [
  { name: 'AED Defibrillator',  status: 'Loaded', icon: '⚡' },
  { name: 'Aspirin 300mg x4',   status: 'Loaded', icon: '💊' },
  { name: 'O₂ Mask + Cannula', status: 'Loaded', icon: '🫁' },
  { name: 'First Aid Kit',      status: 'Loaded', icon: '🩹' },
]

function payloadForCategory(rawCategory) {
  const v = (rawCategory || '').toUpperCase()
  if (v.includes('ALLERG'))
    return {
      kit: 'Universal Allergy Response Kit',
      items: [
        { name: 'EpiPen Auto-Injector', status: 'Loaded', icon: '💉' },
        { name: 'Diphenhydramine 25mg', status: 'Loaded', icon: '💊' },
        { name: 'O₂ Mask + Cannula',   status: 'Loaded', icon: '🫁' },
        { name: 'First Aid Kit',        status: 'Loaded', icon: '🩹' },
      ],
    }
  if (v.includes('CARDIAC'))
    return {
      kit: 'Universal Cardiac Emergency Kit',
      items: [
        { name: 'AED Defibrillator',  status: 'Loaded', icon: '⚡' },
        { name: 'Aspirin 300mg x4',   status: 'Loaded', icon: '💊' },
        { name: 'O₂ Mask + Cannula', status: 'Loaded', icon: '🫁' },
        { name: 'First Aid Kit',      status: 'Loaded', icon: '🩹' },
      ],
    }
  if (v.includes('RESPIR'))
    return {
      kit: 'Universal Respiratory Support Kit',
      items: [
        { name: 'Salbutamol Inhaler', status: 'Loaded', icon: '💨' },
        { name: 'Nebulizer Mask',     status: 'Loaded', icon: '😷' },
        { name: 'O₂ Mask + Cannula', status: 'Loaded', icon: '🫁' },
        { name: 'First Aid Kit',      status: 'Loaded', icon: '🩹' },
      ],
    }
  if (v.includes('BLEED') || v.includes('WOUND') || v.includes('TRAUMA'))
    return {
      kit: 'Universal Bleeding Control Kit',
      items: [
        { name: 'Haemostatic Gauze', status: 'Loaded', icon: '🩸' },
        { name: 'Tourniquet',        status: 'Loaded', icon: '🔴' },
        { name: 'Tranexamic Acid',   status: 'Loaded', icon: '💉' },
        { name: 'First Aid Kit',     status: 'Loaded', icon: '🩹' },
      ],
    }
  return null
}

const batGradient = (pct) =>
  pct >= 60 ? 'linear-gradient(90deg, #22c55e, #86efac)'
  : pct >= 30 ? 'linear-gradient(90deg, #f59e0b, #fcd34d)'
  : 'linear-gradient(90deg, #ef4444, #fca5a5)'

const batTextColor = (pct) =>
  pct >= 60 ? '#16a34a' : pct >= 30 ? '#b45309' : '#dc2626'

const s = {
  card: {
    background: '#fff', borderRadius: '10px',
    boxShadow: '0 2px 12px rgba(12,35,64,0.10)',
    display: 'flex', flexDirection: 'column', overflow: 'hidden', flex: 1,
  },
  header: {
    background: NAVY, color: '#fff', padding: '14px 18px',
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  headerTitle: { margin: 0, fontSize: '14px', fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase' },
  tabRow: { display: 'flex', padding: '10px 12px 0', gap: '8px' },
  tabButton: (active) => ({
    flex: 1, border: 'none', borderRadius: '8px 8px 0 0', padding: '10px 12px', cursor: 'pointer',
    fontSize: '12px', fontWeight: '700', background: active ? NAVY : '#e5e7eb', color: active ? '#fff' : '#475569',
    transition: 'all 0.2s ease', boxShadow: active ? '0 2px 8px rgba(12,35,64,0.2)' : 'none',
  }),
  statusBadge: (status) => ({
    background: status === 'EN ROUTE' ? '#f59e0b' : status === 'STANDBY' ? '#22c55e' : '#8b5cf6',
    color: '#fff', fontSize: '10px', fontWeight: '700',
    padding: '3px 8px', borderRadius: '20px', letterSpacing: '0.5px',
  }),
  spinnerWrap: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '40px 0' },
  spinner: { width: '28px', height: '28px', borderRadius: '50%', border: '3px solid #e8ecf4', borderTopColor: NAVY, animation: 'md-spin 0.7s linear infinite' },
  spinnerText: { fontSize: '11px', color: '#94a3b8' },
  droneVisual: { background: 'linear-gradient(135deg, #0C2340 0%, #1a3a6b 100%)', padding: '20px 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' },
  droneIcon: { fontSize: '40px', filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.4))' },
  droneId: { color: '#94a3b8', fontSize: '11px', letterSpacing: '1px' },
  etaBox: { background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)', borderRadius: '8px', padding: '10px 24px', textAlign: 'center' },
  etaLabel: { color: '#94a3b8', fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '2px', margin: '0 0 2px' },
  etaValue: { color: '#fbbf24', fontSize: '28px', fontWeight: '800', fontFamily: 'monospace' },
  etaSub: { color: '#64748b', fontSize: '10px', marginTop: '2px', margin: '2px 0 0' },
  statsRow: { display: 'flex', borderBottom: '1px solid #e8ecf4' },
  stat: (last) => ({ flex: 1, padding: '12px 14px', borderRight: last ? 'none' : '1px solid #e8ecf4', display: 'flex', flexDirection: 'column', gap: '3px' }),
  statLabel: { fontSize: '10px', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.4px', fontWeight: '600' },
  statValue: { fontSize: '14px', fontWeight: '800', color: NAVY },
  statSub: { fontSize: '10px', color: '#94a3b8' },
  batteryRow: { padding: '12px 18px', borderBottom: '1px solid #e8ecf4' },
  batteryLabel: { display: 'flex', justifyContent: 'space-between', marginBottom: '5px' },
  batteryText: { fontSize: '11px', color: '#6b7a99', fontWeight: '600' },
  payloadSection: { padding: '12px 18px', flex: 1 },
  payloadLabel: { fontSize: '10px', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '700', marginBottom: '8px' },
  payloadItem: { display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', borderRadius: '6px', marginBottom: '5px', background: '#f0fdf4', border: '1px solid #bbf7d0' },
  payloadIcon: { fontSize: '14px' },
  payloadName: { fontSize: '12px', color: '#1e293b', fontWeight: '500', flex: 1 },
  payloadStatus: { fontSize: '10px', fontWeight: '700', color: '#16a34a' },
  routeBar: { padding: '10px 18px', background: '#f8fafd', borderTop: '1px solid #e8ecf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  routeLabel: { fontSize: '10px', color: '#6b7a99' },
  routeValue: { fontSize: '11px', fontWeight: '700', color: NAVY },
  feedSection: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', flex: 1, justifyContent: 'center' },
  feedFrame: { border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px', background: '#f8fafc', display: 'flex', flexDirection: 'column', gap: '10px' },
  feedTopBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  liveBadge: { display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 8px', borderRadius: '999px', background: '#fee2e2', color: '#dc2626', fontSize: '11px', fontWeight: '800', animation: 'md-pulse 1.4s ease-in-out infinite' },
  feedDroneId: { fontSize: '11px', color: '#6b7a99', fontWeight: '700', letterSpacing: '0.4px' },
  feedImage: { width: '100%', borderRadius: '8px', maxHeight: '280px', objectFit: 'cover', display: 'block', background: '#e2e8f0' },
  feedLocation: { fontSize: '12px', color: '#475569', fontWeight: '600' },
  fullscreenButton: { alignSelf: 'flex-start', border: 'none', background: NAVY, color: '#fff', borderRadius: '6px', padding: '7px 10px', cursor: 'pointer', fontSize: '11px', fontWeight: '700' },
  emptyFeed: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#94a3b8', textAlign: 'center', padding: '20px 12px' },
  emptyFeedIcon: { fontSize: '28px' },
  emptyFeedText: { fontSize: '13px', color: '#64748b', fontWeight: '600' },
}

function useCountdown(startSeconds) {
  const [secs, setSecs] = useState(startSeconds ?? 0)
  const prevRef = useRef(startSeconds)

  // Reset when Firebase provides a new starting ETA
  useEffect(() => {
    if (startSeconds != null && startSeconds !== prevRef.current) {
      setSecs(startSeconds)
      prevRef.current = startSeconds
    }
  }, [startSeconds])

  useEffect(() => {
    const id = setInterval(() => setSecs((s) => s > 0 ? s - 1 : 0), 1000)
    return () => clearInterval(id)
  }, [])

  const m = String(Math.floor(secs / 60)).padStart(2, '0')
  const ss = String(secs % 60).padStart(2, '0')
  return `${m}:${ss}`
}

export default function DronePanel({ data, loading, incidentId = 'INC-001' }) {
  const [aiDetections, setAiDetections] = useState(null)
  const [activeTab, setActiveTab] = useState('drone-status')

  useEffect(() => {
    const unsub = onValue(ref(rtdb, `ai_results/${incidentId}/detections`), snap => {
      const detections = snap.val()
      setAiDetections(Array.isArray(detections) ? detections : null)
    })
    return unsub
  }, [incidentId])

  const drone = (!loading && data) ? data : MOCK_DRONE

  const mergedPayload = (() => {
    if (aiDetections && aiDetections.length > 0) {
      const seenItems = new Map()
      const kitNames = []

      aiDetections.forEach((d) => {
        const result = payloadForCategory(d.category)
        if (!result) return
        if (!kitNames.includes(result.kit)) kitNames.push(result.kit)

        result.items.forEach((item) => {
          if (!seenItems.has(item.name)) {
            seenItems.set(item.name, item)
          }
        })
      })

          return {
        items: Array.from(seenItems.values()),
        kitNames,
      }
    }

    if (!loading && data && data.payload) {
      const items = Object.values(data.payload).filter((item) => item && item.name)
      return { items, kitNames: [] }
    }

    return { items: MOCK_PAYLOAD, kitNames: [] }
  })()

  const eta = useCountdown(drone.etaSeconds ?? 312)
  const bat = drone.battery ?? 78
  const streamUrl = typeof drone?.streamUrl === 'string' ? drone.streamUrl.trim() : ''
  const feedLocation = drone?.location || drone?.route || `${drone?.hub || 'Base'} location`

  return (
    <div style={s.card}>
      <style>{`
        @keyframes md-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.75; transform: scale(0.95); }
        }
      `}</style>

      <div style={s.tabRow}>
        <button type="button" style={s.tabButton(activeTab === 'drone-status')} onClick={() => setActiveTab('drone-status')}>
          Drone Status
        </button>
        <button type="button" style={s.tabButton(activeTab === 'live-feed')} onClick={() => setActiveTab('live-feed')}>
          Live Feed
        </button>
      </div>

      <div style={s.header}>
        <h3 style={s.headerTitle}>{activeTab === 'live-feed' ? 'Live Feed' : 'Drone Status'}</h3>
        {activeTab === 'drone-status' && !loading && <span style={s.statusBadge(drone.status)}>{drone.status}</span>}
      </div>

      {activeTab === 'live-feed' ? (
        <div style={s.feedSection}>
          {streamUrl ? (
            <div style={s.feedFrame}>
              <div style={s.feedTopBar}>
                <span style={s.liveBadge}>🔴 LIVE</span>
                <span style={s.feedDroneId}>DRONE ID: {drone.displayId}</span>
              </div>
              <img src={streamUrl} alt={`Live feed for ${drone.displayId}`} style={s.feedImage} />
              <div style={s.feedLocation}>📍 {feedLocation}</div>
              <button type="button" style={s.fullscreenButton} onClick={() => window.open(streamUrl, '_blank', 'noopener,noreferrer')}>
                ⛶ Fullscreen
              </button>
            </div>
          ) : (
            <div style={s.emptyFeed}>
              <div style={s.emptyFeedIcon}>📷</div>
              <div style={s.emptyFeedText}>No live feed available for this drone</div>
            </div>
          )}
        </div>
      ) : loading ? (
        <div style={s.spinnerWrap}>
          <div style={s.spinner} />
          <span style={s.spinnerText}>Loading from Firebase…</span>
        </div>
      ) : (
        <>
          <div style={s.droneVisual}>
            <div style={s.droneIcon}>🚁</div>
            <span style={s.droneId}>UNIT: {drone.displayId}</span>
            <div style={s.etaBox}>
              <p style={s.etaLabel}>Estimated Arrival</p>
              <div style={s.etaValue}>{eta}</div>
              <p style={s.etaSub}>Dispatched from {drone.hub}</p>
            </div>
          </div>

          <div style={s.statsRow}>
            {[
              { label: 'Speed',    value: drone.speed    ? `${drone.speed} km/h`    : '— km/h', sub: 'Max 120' },
              { label: 'Altitude', value: drone.altitude ? `${drone.altitude} m`     : '— m',    sub: 'AGL'    },
              { label: 'Distance', value: drone.distanceKm ? `${drone.distanceKm} km` : '— km', sub: 'Remaining' },
            ].map(({ label, value, sub }, i, arr) => (
              <div key={label} style={s.stat(i === arr.length - 1)}>
                <span style={s.statLabel}>{label}</span>
                <span style={s.statValue}>{value}</span>
                <span style={s.statSub}>{sub}</span>
              </div>
            ))}
          </div>

          <div style={s.batteryRow}>
            <div style={s.batteryLabel}>
              <span style={s.batteryText}>Battery Level</span>
              <span style={{ ...s.batteryText, color: batTextColor(bat), fontWeight: '700' }}>{bat}%</span>
            </div>
            <div style={{ height: '10px', background: '#f1f5f9', borderRadius: '5px', overflow: 'hidden' }}>
              <div style={{ height: '100%', width: `${bat}%`, background: batGradient(bat), borderRadius: '5px' }} />
            </div>
          </div>

          <div style={s.payloadSection}>
            <p style={s.payloadLabel}>Payload — Medical Kit</p>
            {mergedPayload.kitNames.length > 0 && (
              <p style={{ margin: '0 0 10px', fontSize: '11px', color: '#475569' }}>
                {mergedPayload.kitNames.join(' + ')}
              </p>
            )}
            {mergedPayload.items.map((item) => (
              <div key={item.name} style={s.payloadItem}>
                <span style={s.payloadIcon}>{item.icon}</span>
                <span style={s.payloadName}>{item.name}</span>
                <span style={s.payloadStatus}>{item.status}</span>
              </div>
            ))}
          </div>

          <div style={s.routeBar}>
            <span style={s.routeLabel}>Route</span>
            <span style={s.routeValue}>{drone.route}</span>
          </div>
        </>
      )}
    </div>
  )
}
