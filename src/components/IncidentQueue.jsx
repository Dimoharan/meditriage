import { useState } from 'react'

const NAVY = '#0C2340'

const MOCK_INCIDENTS = [
  { id: '#MC-2024-0891', time: '14:32', classification: 'Cardiac Event',        severity: 'Critical', location: 'Demo Zone A',    drone: 'MT-04', status: 'Drone Dispatched' },
  { id: '#MC-2024-0890', time: '14:18', classification: 'Respiratory Distress', severity: 'High',     location: 'Demo Zone B',       drone: 'MT-02', status: 'Doctor Reviewing' },
  { id: '#MC-2024-0889', time: '13:55', classification: 'Traumatic Wound',      severity: 'Medium',   location: 'Demo Zone C',   drone: 'MT-06', status: 'Resolved'         },
  { id: '#MC-2024-0888', time: '13:41', classification: 'Allergic Reaction',    severity: 'High',     location: 'Demo Zone D',    drone: 'MT-01', status: 'Resolved'         },
  { id: '#MC-2024-0887', time: '13:10', classification: 'Stroke',               severity: 'Critical', location: 'Demo Zone E',           drone: 'MT-03', status: 'Resolved'         },
  { id: '#MC-2024-0886', time: '12:48', classification: 'Diabetic Emergency',   severity: 'Medium',   location: 'Demo Zone F',        drone: 'MT-05', status: 'Resolved'         },
]

const FILTERS = ['All', 'Active', 'Critical', 'Resolved']

const severityStyle = {
  Critical: { color: '#b91c1c', background: '#fee2e2', border: '1px solid #fca5a5' },
  High:     { color: '#c2410c', background: '#ffedd5', border: '1px solid #fdba74' },
  Medium:   { color: '#92400e', background: '#fef3c7', border: '1px solid #fcd34d' },
  Low:      { color: '#065f46', background: '#d1fae5', border: '1px solid #6ee7b7' },
}

const statusStyle = {
  'Drone Dispatched': { color: '#1d4ed8', background: '#dbeafe' },
  'Doctor Reviewing': { color: '#7c3aed', background: '#ede9fe' },
  'Resolved':         { color: '#047857', background: '#d1fae5' },
}

const s = {
  wrapper: { background: '#fff', borderRadius: '10px', boxShadow: '0 2px 12px rgba(12,35,64,0.10)', overflow: 'hidden' },
  header: { background: NAVY, color: '#fff', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  headerLeft: { display: 'flex', alignItems: 'center', gap: '12px' },
  headerTitle: { margin: 0, fontSize: '14px', fontWeight: '700', letterSpacing: '0.5px', textTransform: 'uppercase' },
  countBadge: { background: 'rgba(255,255,255,0.15)', color: '#fff', fontSize: '11px', fontWeight: '700', padding: '2px 9px', borderRadius: '20px' },
  filterRow: { display: 'flex', gap: '6px' },
  filterBtn: (active) => ({
    padding: '3px 10px', borderRadius: '20px', fontSize: '11px', fontWeight: '600', border: 'none', cursor: 'pointer',
    background: active ? '#fff' : 'rgba(255,255,255,0.12)',
    color: active ? NAVY : '#94a3b8',
  }),
  table: { width: '100%', borderCollapse: 'collapse' },
  th: { padding: '10px 16px', textAlign: 'left', fontSize: '10px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', borderBottom: '1px solid #e8ecf4', background: '#f8fafd', whiteSpace: 'nowrap' },
  td: (isActive) => ({ padding: '12px 16px', fontSize: '12px', color: '#1e293b', borderBottom: '1px solid #f1f5f9', background: isActive ? '#f0f7ff' : 'transparent', whiteSpace: 'nowrap' }),
  idText: { fontWeight: '700', color: NAVY, fontFamily: 'monospace', fontSize: '11px' },
  pill: (style) => ({ display: 'inline-block', padding: '2px 8px', borderRadius: '10px', fontSize: '10px', fontWeight: '700', ...style }),
  droneTag: { display: 'inline-block', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '700', background: '#f0f4fb', color: NAVY, fontFamily: 'monospace' },
  emptyRow: { padding: '32px', textAlign: 'center', fontSize: '13px', color: '#94a3b8' },
  footer: { padding: '10px 20px', background: '#f8fafd', borderTop: '1px solid #e8ecf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  footerText: { fontSize: '11px', color: '#6b7a99' },
  footerLink: { fontSize: '11px', fontWeight: '600', color: '#2563eb', textDecoration: 'none', cursor: 'pointer' },
}

export default function IncidentQueue({ incidents: propIncidents }) {
  const [filter, setFilter] = useState('All')

  const allIncidents = propIncidents || MOCK_INCIDENTS

  const filtered = allIncidents.filter((row) => {
    if (filter === 'All')      return true
    if (filter === 'Active')   return row.status !== 'Resolved'
    if (filter === 'Critical') return row.severity === 'Critical'
    if (filter === 'Resolved') return row.status === 'Resolved'
    return true
  })

  return (
    <div style={s.wrapper}>
      <div style={s.header}>
        <div style={s.headerLeft}>
          <h3 style={s.headerTitle}>Incident Queue</h3>
          <span style={s.countBadge}>{allIncidents.length} incidents</span>
        </div>
        <div style={s.filterRow}>
          {FILTERS.map((f) => (
            <button key={f} style={s.filterBtn(filter === f)} onClick={() => setFilter(f)}>{f}</button>
          ))}
        </div>
      </div>

      <table style={s.table}>
        <thead>
          <tr>
            {['ID', 'Time', 'Classification', 'Severity', 'Location', 'Drone', 'Status'].map((h) => (
              <th key={h} style={s.th}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filtered.length === 0 ? (
            <tr><td colSpan={7} style={s.emptyRow}>No incidents match this filter.</td></tr>
          ) : (
            filtered.map((row) => {
              const isActive = row.status !== 'Resolved'
              return (
                <tr key={row.id}>
                  <td style={s.td(isActive)}><span style={s.idText}>{row.id}</span></td>
                  <td style={s.td(isActive)}>{row.time}</td>
                  <td style={s.td(isActive)}>{row.classification}</td>
                  <td style={s.td(isActive)}><span style={s.pill(severityStyle[row.severity] || {})}>{row.severity}</span></td>
                  <td style={s.td(isActive)}>{row.location}</td>
                  <td style={s.td(isActive)}><span style={s.droneTag}>{row.drone}</span></td>
                  <td style={s.td(isActive)}><span style={s.pill(statusStyle[row.status] || {})}>{row.status}</span></td>
                </tr>
              )
            })
          )}
        </tbody>
      </table>

      <div style={s.footer}>
        <span style={s.footerText}>Showing {filtered.length} of {allIncidents.length} incidents today</span>
        <span style={s.footerLink}>View Full History →</span>
      </div>
    </div>
  )
}
