const NAVY = '#0C2340'

const STATUS = {
  'En Route':  { bg: '#dbeafe', color: '#1d4ed8', dot: '#3b82f6' },
  'Standby':   { bg: '#dcfce7', color: '#166534', dot: '#22c55e' },
  'Returning': { bg: '#ffedd5', color: '#c2410c', dot: '#f97316' },
  'Charging':  { bg: '#fee2e2', color: '#dc2626', dot: '#ef4444' },
}

const batColor = (pct) =>
  pct >= 60 ? '#22c55e' : pct >= 30 ? '#f59e0b' : '#ef4444'

function normalizeStatus(raw) {
  const s = (raw || '').toLowerCase().replace(/_/g, ' ')
  if (s.includes('en route') || s.includes('active') || s.includes('dispatch')) return 'En Route'
  if (s.includes('return'))                                                       return 'Returning'
  if (s.includes('charg') || s.includes('maintenance'))                           return 'Charging'
  return 'Standby'
}

function normalizeFleet(raw) {
  if (!raw) return []
  return Object.entries(raw).map(([key, d]) => ({
    key,
    displayId: d.displayId || d.droneId || d.unitId || d.id || key,
    status:    normalizeStatus(d.status),
    battery:   d.battery    ?? d.batteryPct  ?? d.battery_pct  ?? 0,
    mission:   d.currentMission || d.mission || d.incidentId || d.assignedTo || null,
  }))
}

export default function DroneFleetPanel({ dronesRaw, loading, selectedDroneKey, onSelectDrone }) {
  const drones = normalizeFleet(dronesRaw)

  const counts = {}
  drones.forEach(d => { counts[d.status] = (counts[d.status] || 0) + 1 })
  const ORDER = ['En Route', 'Standby', 'Returning', 'Charging']
  const summaryParts = ORDER.filter(s => counts[s]).map(s => `${counts[s]} ${s}`)

  return (
    <div style={{
      background: '#dde5f0',
      borderRadius: '10px',
      padding: '14px 18px 16px',
      boxShadow: '0 1px 4px rgba(12,35,64,0.08)',
    }}>
      {/* Header row */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '11px', color: '#475569', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Drone Fleet Overview
          </span>
          {!loading && (
            <span style={{
              fontSize: '10px', fontWeight: '700', color: '#fff',
              background: NAVY, padding: '2px 8px', borderRadius: '10px',
            }}>
              {drones.length} {drones.length === 1 ? 'unit' : 'units'}
            </span>
          )}
        </div>

        {!loading && summaryParts.length > 0 && (
          <span style={{ fontSize: '11px', color: '#475569', fontWeight: '500' }}>
            Fleet Status: {summaryParts.join(' · ')}
          </span>
        )}
      </div>

      {/* Cards row */}
      {loading ? (
        <div style={{ display: 'flex', gap: '10px' }}>
          {[1, 2, 3].map(i => (
            <div key={i} style={{
              background: 'rgba(255,255,255,0.5)', borderRadius: '8px',
              minWidth: '152px', height: '116px',
              animation: 'fleet-pulse 1.4s ease-in-out infinite',
              animationDelay: `${i * 0.15}s`,
            }} />
          ))}
          <style>{`@keyframes fleet-pulse { 0%,100%{opacity:.5} 50%{opacity:.9} }`}</style>
        </div>
      ) : drones.length === 0 ? (
        <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0, textAlign: 'center', padding: '16px 0' }}>
          No drone data in Firebase /drones
        </p>
      ) : (
        <div style={{ display: 'flex', gap: '10px', overflowX: 'auto', paddingBottom: '2px' }}>
          {drones.map(drone => {
            const isSelected = drone.key === selectedDroneKey
            const ss  = STATUS[drone.status] || STATUS['Standby']
            const bat = drone.battery

            return (
              <div
                key={drone.key}
                onClick={() => onSelectDrone && onSelectDrone(drone.key, drone.mission)}
                style={{
                  background: isSelected ? '#eff6ff' : '#fff',
                  borderRadius: '8px',
                  padding: '11px 13px',
                  minWidth: '152px',
                  maxWidth: '152px',
                  flexShrink: 0,
                  boxShadow: isSelected
                    ? '0 2px 10px rgba(12,35,64,0.18)'
                    : '0 1px 4px rgba(12,35,64,0.10)',
                  border: isSelected
                    ? `2px solid ${NAVY}`
                    : '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '7px',
                  cursor: 'pointer',
                  transition: 'box-shadow 0.15s ease, border-color 0.15s ease, background 0.15s ease',
                }}
              >
                {/* Icon + ID row — "Viewing" badge on the right when selected */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '17px', lineHeight: 1, flexShrink: 0 }}>🚁</span>
                  <span style={{
                    fontSize: '11px', fontWeight: '800', color: NAVY,
                    fontFamily: 'monospace', letterSpacing: '0.2px',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    flex: 1,
                  }}>
                    {drone.displayId}
                  </span>
                  {isSelected && (
                    <span style={{
                      fontSize: '8px', fontWeight: '700', color: '#fff',
                      background: NAVY, padding: '2px 5px', borderRadius: '4px',
                      textTransform: 'uppercase', letterSpacing: '0.4px', flexShrink: 0,
                    }}>
                      Viewing
                    </span>
                  )}
                </div>

                {/* Status badge */}
                <div style={{
                  display: 'inline-flex', alignItems: 'center', gap: '5px',
                  background: ss.bg, borderRadius: '20px',
                  padding: '3px 8px', alignSelf: 'flex-start',
                }}>
                  <span style={{
                    width: '6px', height: '6px', borderRadius: '50%',
                    background: ss.dot, flexShrink: 0,
                  }} />
                  <span style={{ fontSize: '10px', fontWeight: '700', color: ss.color }}>
                    {drone.status}
                  </span>
                </div>

                {/* Battery bar */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
                    <span style={{ fontSize: '9px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.3px' }}>
                      Battery
                    </span>
                    <span style={{ fontSize: '9px', fontWeight: '700', color: batColor(bat) }}>
                      {bat}%
                    </span>
                  </div>
                  <div style={{ height: '5px', background: '#f1f5f9', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', width: `${bat}%`,
                      background: batColor(bat), borderRadius: '3px',
                      transition: 'width 0.4s ease',
                    }} />
                  </div>
                </div>

                {/* Mission */}
                <div style={{
                  fontSize: '10px',
                  color: drone.mission ? '#1d4ed8' : '#94a3b8',
                  fontWeight: drone.mission ? '700' : '400',
                  overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                }}>
                  {drone.mission ? `📋 ${drone.mission}` : '✓ Available'}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
