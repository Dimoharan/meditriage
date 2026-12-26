import { useState } from 'react'
import { ref, set } from 'firebase/database'
import { rtdb } from '../firebase/config'

const MODEL_ONLINE = !!import.meta.env.VITE_TRIAGE_API_URL

const NAVY = '#0C2340'
const DIAGNOSES = ['Cardiac Event', 'Allergic Reaction', 'Respiratory Distress', 'Traumatic Wound']

const MOCK_CONDITIONS = [
  { label: 'Cardiac Event',        value: 87, color: '#ef4444' },
  { label: 'Allergic Reaction',    value: 34, color: '#f97316' },
  { label: 'Respiratory Distress', value: 61, color: '#eab308' },
  { label: 'Traumatic Wound',      value: 12, color: '#6b7a99' },
  { label: 'Stroke',               value: 29, color: '#8b5cf6' },
]

const MOCK_MEDICATIONS = [
  { name: 'Aspirin 300mg',       route: 'Oral',          priority: 'Immediate'  },
  { name: 'Nitroglycerin 0.4mg', route: 'Sublingual',    priority: 'Immediate'  },
  { name: 'Oxygen',              route: 'Nasal Cannula', priority: 'Concurrent' },
]

function medicationsForVerdict(rawVerdict) {
  const v = (rawVerdict || '').toUpperCase()
  if (v.includes('ALLERG'))
    return [
      { name: 'Epinephrine (EpiPen) 0.3mg', route: 'IM',             priority: 'Immediate'  },
      { name: 'Diphenhydramine 25mg',        route: 'Oral',           priority: 'Immediate'  },
      { name: 'Prednisolone 40mg',           route: 'Oral',           priority: 'Concurrent' },
    ]
  if (v.includes('CARDIAC'))
    return [
      { name: 'Aspirin 300mg',       route: 'Oral',          priority: 'Immediate'  },
      { name: 'Nitroglycerin 0.4mg', route: 'Sublingual',    priority: 'Immediate'  },
      { name: 'Oxygen',              route: 'Nasal Cannula', priority: 'Concurrent' },
    ]
  if (v.includes('RESPIR') || v.includes('BREATH'))
    return [
      { name: 'Salbutamol Inhaler', route: 'Inhalation',    priority: 'Immediate'  },
      { name: 'Prednisolone 40mg',  route: 'Oral',          priority: 'Concurrent' },
      { name: 'Oxygen',             route: 'Nasal Cannula', priority: 'Concurrent' },
    ]
  if (v.includes('BLEED') || v.includes('WOUND') || v.includes('TRAUMA'))
    return [
      { name: 'Haemostatic Gauze',  route: 'Topical', priority: 'Immediate'  },
      { name: 'Tranexamic Acid 1g', route: 'IV',      priority: 'Immediate'  },
      { name: 'Morphine 5mg',       route: 'IV',      priority: 'Concurrent' },
    ]
  return MOCK_MEDICATIONS
}

function normalizeConfidence(value) {
  if (typeof value !== 'number') return 0
  return value <= 1 ? Math.round(value * 100) : Math.round(value)
}

function normalizeCategory(rawCategory) {
  const category = (rawCategory || '').toUpperCase()
  if (category.includes('ALLERG')) return 'allergy'
  if (category.includes('CARDIAC')) return 'cardiac'
  if (category.includes('RESPIR') || category.includes('BREATH')) return 'respiratory'
  if (category.includes('BLEED') || category.includes('WOUND') || category.includes('TRAUMA')) return 'wound'
  return 'cardiac'
}

function medicationsForCategory(category) {
  switch (category) {
    case 'allergy':
      return [
        { name: 'Epinephrine (EpiPen) 0.3mg', route: 'IM',             priority: 'Immediate'  },
        { name: 'Diphenhydramine 25mg',        route: 'Oral',           priority: 'Immediate'  },
        { name: 'Prednisolone 40mg',           route: 'Oral',           priority: 'Concurrent' },
      ]
    case 'cardiac':
      return [
        { name: 'Aspirin 300mg',       route: 'Oral',          priority: 'Immediate'  },
        { name: 'Nitroglycerin 0.4mg', route: 'Sublingual',    priority: 'Immediate'  },
        { name: 'Oxygen',              route: 'Nasal Cannula', priority: 'Concurrent' },
      ]
    case 'respiratory':
      return [
        { name: 'Salbutamol Inhaler', route: 'Inhalation',    priority: 'Immediate'  },
        { name: 'Prednisolone 40mg',  route: 'Oral',          priority: 'Concurrent' },
        { name: 'Oxygen',             route: 'Nasal Cannula', priority: 'Concurrent' },
      ]
    case 'wound':
      return [
        { name: 'Haemostatic Gauze',  route: 'Topical', priority: 'Immediate'  },
        { name: 'Tranexamic Acid 1g', route: 'IV',      priority: 'Immediate'  },
        { name: 'Morphine 5mg',       route: 'IV',      priority: 'Concurrent' },
      ]
    default:
      return MOCK_MEDICATIONS
  }
}

function buildMedicationGroups(detections) {
  const seen = new Set()
  const groups = []
  const categorySeen = new Set()

  detections.forEach((d) => {
    const normalized = normalizeCategory(d.category)
    if (categorySeen.has(normalized)) return
    categorySeen.add(normalized)

    const medications = medicationsForCategory(normalized).filter((m) => {
      if (seen.has(m.name)) return false
      seen.add(m.name)
      return true
    })

    if (medications.length) {
      groups.push({
        categoryKey: normalized,
        categoryName: d.category || normalized.replace(/^[a-z]/, (c) => c.toUpperCase()),
        medications,
      })
    }
  })

  return groups
}

const MOCK_VERDICT = {
  verdict:     'CARDIAC EVENT',
  verdictSub:  'STEMI suspected — Immediate intervention required',
  confidence:  87,
  verdictDesc: 'Symptoms strongly indicate acute myocardial infarction. Left arm radiation and cyanosis detected via voice stress analysis.',
  updatedAt:   '14:32:40',
}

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
  badge: (conf) => ({
    background: conf >= 80 ? '#22c55e' : conf >= 50 ? '#f59e0b' : '#ef4444',
    color: '#fff', fontSize: '10px', fontWeight: '700',
    padding: '3px 8px', borderRadius: '20px', letterSpacing: '0.5px',
  }),
  spinnerWrap: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '40px 0' },
  spinner: { width: '28px', height: '28px', borderRadius: '50%', border: '3px solid #e8ecf4', borderTopColor: NAVY, animation: 'md-spin 0.7s linear infinite' },
  spinnerText: { fontSize: '11px', color: '#94a3b8' },
  section: { padding: '14px 18px', borderBottom: '1px solid #e8ecf4' },
  sectionLabel: { fontSize: '10px', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '700', marginBottom: '10px' },
  barRow: { marginBottom: '10px' },
  barHeader: { display: 'flex', justifyContent: 'space-between', marginBottom: '4px' },
  barName: { fontSize: '12px', color: '#1e293b', fontWeight: '500' },
  barPct: (color) => ({ fontSize: '12px', fontWeight: '700', color }),
  barTrack: { height: '8px', background: '#f1f5f9', borderRadius: '4px', overflow: 'hidden' },
  barFill: (pct, color) => ({ height: '100%', width: `${pct}%`, background: color, borderRadius: '4px', transition: 'width 0.6s ease' }),
  verdictBox: {
    margin: '0 18px 0',
    background: 'linear-gradient(135deg, #fef2f2, #fee2e2)',
    border: '2px solid #ef4444', borderRadius: '8px', padding: '14px 16px',
  },
  verdictLabel: { fontSize: '10px', color: '#991b1b', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' },
  verdictTitle: { fontSize: '16px', fontWeight: '800', color: '#b91c1c', margin: '0 0 4px' },
  verdictSub: { fontSize: '11px', color: '#7f1d1d' },
  confidenceRow: { display: 'flex', alignItems: 'center', gap: '10px', margin: '8px 0 0' },
  confidenceArc: { width: '48px', height: '48px', borderRadius: '50%', border: '4px solid #ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  confidencePct: { fontSize: '13px', fontWeight: '800', color: '#b91c1c' },
  confidenceDesc: { fontSize: '11px', color: '#7f1d1d', lineHeight: '1.4', margin: 0 },
  countBadge: {
    display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
    background: '#e0f2fe', color: '#0369a1', fontSize: '10px', fontWeight: '700',
    padding: '4px 8px', borderRadius: '999px', letterSpacing: '0.5px', marginLeft: '8px',
  },
  secondaryCard: {
    marginTop: '12px', padding: '12px 14px', borderRadius: '10px',
    border: '1px solid #e2e8f0', background: '#ffffff',
  },
  secondaryCardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' },
  secondaryCardTitle: { fontSize: '14px', fontWeight: '700', color: '#0f172a', margin: 0 },
  secondaryCardMeta: { fontSize: '11px', color: '#64748b' },
  conditionGroup: { marginTop: '12px' },
  conditionGroupTitle: { margin: '0 0 8px', fontSize: '12px', fontWeight: '700', color: '#1e293b' },
  actionRow: { padding: '12px 18px', display: 'flex', gap: '8px', borderBottom: '1px solid #e8ecf4' },
  approveBtn: (disabled) => ({
    flex: 1, padding: '10px 8px', border: 'none', borderRadius: '8px',
    background: disabled ? '#86efac' : '#16a34a',
    color: '#fff', fontSize: '12px', fontWeight: '700',
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
  }),
  overrideBtn: (disabled) => ({
    flex: 1, padding: '10px 8px', border: 'none', borderRadius: '8px',
    background: disabled ? '#fcd34d' : '#d97706',
    color: '#fff', fontSize: '12px', fontWeight: '700',
    cursor: disabled ? 'not-allowed' : 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px',
  }),
  medSection: { padding: '12px 18px', flex: 1 },
  medRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '7px 10px', borderRadius: '6px', marginBottom: '6px', background: '#f8fafd', border: '1px solid #e8ecf4' },
  medName: { fontSize: '12px', fontWeight: '600', color: NAVY },
  medRoute: { fontSize: '11px', color: '#6b7a99' },
  medPriority: (p) => ({
    fontSize: '10px', fontWeight: '700',
    color: p === 'Immediate' ? '#dc2626' : '#2563eb',
    background: p === 'Immediate' ? '#fee2e2' : '#dbeafe',
    padding: '2px 7px', borderRadius: '10px',
  }),
  footer: { padding: '8px 18px', background: '#f8fafd', borderTop: '1px solid #e8ecf4', display: 'flex', justifyContent: 'space-between' },
  footerText: { fontSize: '10px', color: '#94a3b8' },
  footerValue: { fontSize: '10px', fontWeight: '700', color: NAVY },
}

/* ── Toast styles ─────────────────────────────────────────────────────────── */
const toastBg = { success: '#166534', warning: '#92400e', error: '#991b1b' }
const toastIcon = { success: '✓', warning: '⚠', error: '✕' }

export default function AIResultPanel({ data, loading, incidentId = 'INC-001' }) {
  const [toast,        setToast]        = useState(null)
  const [showOverride, setShowOverride] = useState(false)
  const [overrideDx,   setOverrideDx]   = useState(DIAGNOSES[0])
  const [saving,       setSaving]       = useState(false)

  function showToast(msg, type = 'success') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3500)
  }

  async function handleApprove() {
    setSaving(true)
    try {
      await set(ref(rtdb, `/incidents/${incidentId}/status`), 'dispatched')
      showToast('Drone dispatched successfully', 'success')
    } catch (e) {
      showToast('Write failed: ' + e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  async function handleConfirmOverride() {
    setSaving(true)
    try {
      await set(ref(rtdb, `/incidents/${incidentId}/classification`), overrideDx)
      setShowOverride(false)
      showToast(`Diagnosis overridden to "${overrideDx}"`, 'warning')
    } catch (e) {
      showToast('Write failed: ' + e.message, 'error')
    } finally {
      setSaving(false)
    }
  }

  // Support both old format ({conditions, verdict, verdictSub}) and new triage format
  // ({cardiac, allergy, respiratory, wound, verdict, verdictDetail, severity, payload})
  const liveData = !loading && data

  const conditions = liveData
    ? (data.conditions
        ? Object.values(data.conditions)
        : [
            { label: 'Cardiac Event',        value: data.cardiac     ?? 0, color: '#ef4444' },
            { label: 'Allergic Reaction',    value: data.allergy     ?? 0, color: '#f97316' },
            { label: 'Respiratory Distress', value: data.respiratory ?? 0, color: '#eab308' },
            { label: 'Traumatic Wound',      value: data.wound       ?? 0, color: '#6b7a99' },
          ])
    : MOCK_CONDITIONS

  const detections = liveData && Array.isArray(data.detections) && data.detections.length > 0
    ? data.detections.slice().sort((a, b) => normalizeConfidence(b.confidence) - normalizeConfidence(a.confidence))
    : null

  const primaryDetection = detections?.[0]

  const verdict = liveData ? {
    verdict:     primaryDetection ? (primaryDetection.category || data.verdict || MOCK_VERDICT.verdict).toUpperCase() : ((data.verdict || MOCK_VERDICT.verdict)).toUpperCase(),
    verdictSub:  primaryDetection ? (primaryDetection.severity || data.verdictDetail || data.verdictSub) : (data.verdictDetail || data.verdictSub || MOCK_VERDICT.verdictSub),
    confidence:  primaryDetection ? normalizeConfidence(primaryDetection.confidence) : (data.confidence ?? MOCK_VERDICT.confidence),
    verdictDesc: primaryDetection
                   ? `Severity: ${primaryDetection.severity} · Payload: ${primaryDetection.payload}`
                   : data.verdictDesc   || (data.severity && data.payload
                       ? `Severity: ${data.severity} · Payload: ${data.payload}`
                       : MOCK_VERDICT.verdictDesc),
    updatedAt:   data.updatedAt     || (data.timestamp ? data.timestamp.slice(11, 16) : MOCK_VERDICT.updatedAt),
  } : MOCK_VERDICT

  const additionalDetections = detections && detections.length > 1 ? detections.slice(1) : []
  const detectionCountBadge = detections && detections.length > 1 ? `${detections.length} CONDITIONS DETECTED` : null

  const medications = liveData
    ? detections
      ? detections.length === 1
        ? medicationsForVerdict(primaryDetection.category)
        : []
      : medicationsForVerdict(data.verdict)
    : MOCK_MEDICATIONS

  const medicationGroups = liveData && detections && detections.length > 1
    ? buildMedicationGroups(detections)
    : null

  const conf = verdict.confidence ?? 87

  return (
    <>
      <style>{`
        @keyframes toast-in { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:translateY(0); } }
        @keyframes pulse-dot { 0%,100%{opacity:1} 50%{opacity:0.3} }
      `}</style>

      <div style={s.card}>
        <div style={s.header}>
          <h3 style={s.headerTitle}>AI Diagnosis</h3>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {/* Model status indicator */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              <span style={{
                width: '7px', height: '7px', borderRadius: '50%', display: 'inline-block', flexShrink: 0,
                background: MODEL_ONLINE ? '#22c55e' : '#ef4444',
                animation: MODEL_ONLINE ? 'pulse-dot 1.4s ease-in-out infinite' : 'none',
              }}/>
              <span style={{ fontSize: '10px', fontWeight: '600', color: MODEL_ONLINE ? '#86efac' : '#fca5a5' }}>
                {MODEL_ONLINE ? 'Model Online' : 'Model Offline'}
              </span>
            </div>
            <span style={s.badge(conf)}>{conf}% CONFIDENCE</span>
          </div>
        </div>

        {loading ? (
          <div style={s.spinnerWrap}>
            <div style={s.spinner} />
            <span style={s.spinnerText}>Loading from Firebase…</span>
          </div>
        ) : (
          <>
            {/* Confidence bars */}
            <div style={s.section}>
              <p style={s.sectionLabel}>Condition Probability Analysis</p>
              {conditions.map((c) => (
                <div key={c.label} style={s.barRow}>
                  <div style={s.barHeader}>
                    <span style={s.barName}>{c.label}</span>
                    <span style={s.barPct(c.color)}>{c.value}%</span>
                  </div>
                  <div style={s.barTrack}>
                    <div style={s.barFill(c.value, c.color)} />
                  </div>
                </div>
              ))}
            </div>

            {/* Verdict box */}
            <div style={{ padding: '14px 18px 0' }}>
              <div style={s.verdictBox}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                  <p style={s.verdictLabel}>Primary Verdict</p>
                  {detectionCountBadge && <span style={s.countBadge}>{detectionCountBadge}</span>}
                </div>
                <h2 style={s.verdictTitle}>{verdict.verdict}</h2>
                <p style={s.verdictSub}>{verdict.verdictSub}</p>
                <div style={s.confidenceRow}>
                  <div style={s.confidenceArc}>
                    <span style={s.confidencePct}>{conf}%</span>
                  </div>
                  <p style={s.confidenceDesc}>{verdict.verdictDesc}</p>
                </div>
              </div>

              {additionalDetections.length > 0 && additionalDetections.map((d, index) => {
                const confPct = normalizeConfidence(d.confidence)
                return (
                  <div key={`${d.category}-${confPct}-${index}`} style={s.secondaryCard}>
                    <div style={s.secondaryCardHeader}>
                      <h4 style={s.secondaryCardTitle}>{d.category}</h4>
                      <span style={s.badge(confPct)}>{confPct}%</span>
                    </div>
                    <div style={s.secondaryCardMeta}>{d.severity || 'Severity unknown'}</div>
                    <p style={{ margin: '10px 0 0', fontSize: '12px', color: '#475569' }}>{d.payload}</p>
                  </div>
                )
              })}
            </div>

            {/* Action buttons */}
            <div style={s.actionRow}>
              <button style={s.approveBtn(saving)} onClick={handleApprove} disabled={saving}>
                🚁 Approve &amp; Dispatch
              </button>
              <button style={s.overrideBtn(saving)} onClick={() => setShowOverride(true)} disabled={saving}>
                ⚠ Override Diagnosis
              </button>
            </div>

            {/* Medications */}
            <div style={s.medSection}>
              <p style={{ ...s.sectionLabel, marginBottom: '8px' }}>Recommended Medications</p>
              {medicationGroups ? (
                medicationGroups.map((group) => (
                  <div key={group.categoryKey} style={s.conditionGroup}>
                    <p style={s.conditionGroupTitle}>For {group.categoryName}</p>
                    {group.medications.map((m) => (
                      <div key={m.name} style={s.medRow}>
                        <div>
                          <div style={s.medName}>{m.name}</div>
                          <div style={s.medRoute}>{m.route}</div>
                        </div>
                        <span style={s.medPriority(m.priority)}>{m.priority}</span>
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                medications.map((m) => (
                  <div key={m.name} style={s.medRow}>
                    <div>
                      <div style={s.medName}>{m.name}</div>
                      <div style={s.medRoute}>{m.route}</div>
                    </div>
                    <span style={s.medPriority(m.priority)}>{m.priority}</span>
                  </div>
                ))
              )}
            </div>

            <div style={s.footer}>
              <span style={s.footerText}>Model: MediAI v3.2</span>
              <span style={s.footerValue}>Last updated {verdict.updatedAt}</span>
            </div>
          </>
        )}
      </div>

      {/* ── Toast notification ─────────────────────────────────────────────── */}
      {toast && (
        <div style={{
          position: 'fixed', bottom: '28px', right: '28px', zIndex: 9999,
          background: toastBg[toast.type] || toastBg.success,
          color: '#fff', padding: '13px 20px', borderRadius: '10px',
          boxShadow: '0 8px 28px rgba(0,0,0,0.28)',
          fontSize: '13px', fontWeight: '600',
          display: 'flex', alignItems: 'center', gap: '10px',
          animation: 'toast-in 0.25s ease',
          maxWidth: '340px', lineHeight: '1.4',
        }}>
          <span style={{ fontSize: '16px' }}>{toastIcon[toast.type]}</span>
          {toast.msg}
        </div>
      )}

      {/* ── Override modal ─────────────────────────────────────────────────── */}
      {showOverride && (
        <>
          {/* backdrop */}
          <div
            onClick={() => setShowOverride(false)}
            style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.45)', zIndex: 9998 }}
          />
          {/* modal */}
          <div style={{
            position: 'fixed', top: '50%', left: '50%',
            transform: 'translate(-50%, -50%)',
            background: '#fff', borderRadius: '12px', padding: '28px 28px 24px',
            zIndex: 9999, width: '380px', maxWidth: 'calc(100vw - 48px)',
            boxShadow: '0 24px 64px rgba(0,0,0,0.3)',
          }}>
            {/* Modal header */}
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: '6px' }}>
              <div>
                <h3 style={{ margin: 0, color: NAVY, fontSize: '17px', fontWeight: '800' }}>Override AI Diagnosis</h3>
                <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#6b7a99' }}>
                  Incident: <strong>{incidentId}</strong>
                </p>
              </div>
              <button
                onClick={() => setShowOverride(false)}
                style={{ background: 'none', border: 'none', fontSize: '20px', cursor: 'pointer', color: '#94a3b8', lineHeight: 1, padding: '0 0 0 8px' }}
              >×</button>
            </div>

            <div style={{ height: '1px', background: '#e8ecf4', margin: '16px 0' }} />

            <label style={{ fontSize: '11px', fontWeight: '700', color: NAVY, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', marginBottom: '6px' }}>
              Correct Diagnosis
            </label>
            <select
              value={overrideDx}
              onChange={(e) => setOverrideDx(e.target.value)}
              style={{
                width: '100%', padding: '11px 12px', marginBottom: '20px',
                border: '1.5px solid #d0d8e8', borderRadius: '8px',
                fontSize: '14px', color: NAVY, background: '#f8fafd',
                outline: 'none', cursor: 'pointer',
              }}
            >
              {DIAGNOSES.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                onClick={() => setShowOverride(false)}
                style={{
                  flex: 1, padding: '11px', border: '1.5px solid #d0d8e8',
                  borderRadius: '8px', background: '#fff', color: '#475569',
                  fontSize: '13px', fontWeight: '600', cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmOverride}
                disabled={saving}
                style={{
                  flex: 1, padding: '11px', border: 'none',
                  borderRadius: '8px',
                  background: saving ? '#94a3b8' : NAVY,
                  color: '#fff', fontSize: '13px', fontWeight: '700',
                  cursor: saving ? 'not-allowed' : 'pointer',
                }}
              >
                {saving ? 'Saving…' : 'Confirm Override'}
              </button>
            </div>
          </div>
        </>
      )}
    </>
  )
}
