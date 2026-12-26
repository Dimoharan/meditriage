import { useState } from 'react'
import { runTriage } from '../services/triageService'

const NAVY = '#0C2340'

const MOCK_CALLER = {
  caller:   'Demo',
  phone:    'Demo number',
  location: 'Demo',
  callId:   '#MC-2024-0891',
  duration: '00:08:42',
}

const MOCK_TRANSCRIPT = [
  { time: '14:32:01', speaker: 'Caller', text: "Hello? My father collapsed, he can't breathe properly!" },
  { time: '14:32:08', speaker: 'AI',     text: 'Stay calm. Is he conscious and responsive?' },
  { time: '14:32:14', speaker: 'Caller', text: "He's awake but his lips are turning blue, he's holding his chest." },
  { time: '14:32:22', speaker: 'AI',     text: 'Understood. Keep him seated upright. Help is on the way.' },
  { time: '14:32:31', speaker: 'Caller', text: 'He said the pain is going to his left arm. Please hurry!' },
  { time: '14:32:40', speaker: 'AI',     text: 'Noted. Do not give food or water. Loosen any tight clothing now.' },
]

const waveBars = [10, 16, 22, 14, 20, 12, 18, 24, 10, 16, 20, 14]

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
  liveLabel: { fontSize: '12px', color: '#86efac', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '6px' },
  liveDot: { width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', display: 'inline-block' },
  spinnerWrap: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '12px', padding: '40px 0' },
  spinner: { width: '28px', height: '28px', borderRadius: '50%', border: '3px solid #e8ecf4', borderTopColor: NAVY, animation: 'md-spin 0.7s linear infinite' },
  spinnerText: { fontSize: '11px', color: '#94a3b8' },
  callerInfo: { padding: '14px 18px', borderBottom: '1px solid #e8ecf4', display: 'flex', gap: '24px', background: '#f8fafd', flexWrap: 'wrap' },
  infoItem: { display: 'flex', flexDirection: 'column', gap: '2px' },
  infoLabel: { fontSize: '10px', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px', fontWeight: '600' },
  infoValue: { fontSize: '13px', color: NAVY, fontWeight: '700' },
  audioBar: { padding: '10px 18px', borderBottom: '1px solid #e8ecf4', display: 'flex', alignItems: 'center', gap: '10px', background: '#f0f7f0' },
  waveBar: (h) => ({ width: '3px', height: `${h}px`, background: '#22c55e', borderRadius: '2px', display: 'inline-block', margin: '0 1px' }),
  audioLabel: { fontSize: '11px', color: '#16a34a', fontWeight: '600', marginLeft: '4px' },
  transcriptBox: { flex: 1, overflowY: 'auto', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '240px' },
  bubble: (isAI) => ({
    maxWidth: '88%', alignSelf: isAI ? 'flex-start' : 'flex-end',
    background: isAI ? '#f0f4fb' : '#dbeafe',
    borderRadius: isAI ? '4px 12px 12px 12px' : '12px 4px 12px 12px', padding: '8px 12px',
  }),
  bubbleHeader: { display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '3px' },
  bubbleSpeaker: (isAI) => ({ fontSize: '10px', fontWeight: '700', color: isAI ? NAVY : '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.4px' }),
  bubbleTime: { fontSize: '10px', color: '#94a3b8' },
  bubbleText: { fontSize: '12px', color: '#1e293b', lineHeight: '1.5', margin: 0 },
  durationBar: { padding: '10px 18px', background: '#f8fafd', borderTop: '1px solid #e8ecf4', display: 'flex', justifyContent: 'space-between', alignItems: 'center' },
  durationLabel: { fontSize: '11px', color: '#6b7a99' },
  durationValue: { fontSize: '13px', fontWeight: '700', color: NAVY },
  analyseSection: { padding: '12px 18px', borderTop: '1px solid #e8ecf4', background: '#f8fafd', display: 'flex', flexDirection: 'column', gap: '8px' },
  analyseLabel: { fontSize: '10px', fontWeight: '700', color: '#6b7a99', textTransform: 'uppercase', letterSpacing: '0.5px' },
  textarea: { width: '100%', minHeight: '70px', padding: '9px 11px', border: '1.5px solid #d0d8e8', borderRadius: '7px', fontSize: '12px', color: NAVY, background: '#fff', resize: 'vertical', outline: 'none', fontFamily: 'inherit', lineHeight: '1.5', boxSizing: 'border-box' },
  analyseRow: { display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '8px' },
  analyseBtn: (busy) => ({ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 16px', borderRadius: '7px', border: 'none', background: busy ? '#6b7a99' : NAVY, color: '#fff', fontSize: '12px', fontWeight: '700', cursor: busy ? 'not-allowed' : 'pointer' }),
  spinnerInline: { width: '13px', height: '13px', borderRadius: '50%', border: '2px solid rgba(255,255,255,0.3)', borderTopColor: '#fff', animation: 'md-spin 0.7s linear infinite', flexShrink: 0 },
}

export default function CallPanel({ data, loading, incidentId = 'INC-001', onAnalysisDone }) {
  const [transcriptInput, setTranscriptInput] = useState('')
  const [analysing,       setAnalysing]       = useState(false)

  async function handleAnalyse() {
    if (!transcriptInput.trim() || analysing) return
    setAnalysing(true)
    try {
      await runTriage(transcriptInput.trim(), incidentId)
      onAnalysisDone?.(true)
    } catch (err) {
      console.error('[Triage] runTriage failed:', err.message)
      onAnalysisDone?.(false, err.message)
    } finally {
      setAnalysing(false)
    }
  }

  const caller     = (data && !loading) ? data : MOCK_CALLER
  const transcript = (data && !loading && data.transcript)
    ? Object.values(data.transcript).sort((a, b) => (a.time || '').localeCompare(b.time || ''))
    : MOCK_TRANSCRIPT

  return (
    <div style={s.card}>
      <div style={s.header}>
        <h3 style={s.headerTitle}>Live Call</h3>
        <span style={s.liveLabel}><span style={s.liveDot} />ACTIVE</span>
      </div>

      {loading ? (
        <div style={s.spinnerWrap}>
          <div style={s.spinner} />
          <span style={s.spinnerText}>Loading from Firebase…</span>
        </div>
      ) : (
        <>
          <div style={s.callerInfo}>
            {[
              { label: 'Caller',   value: caller.caller   },
              { label: 'Phone',    value: caller.phone    },
              { label: 'Location', value: caller.location },
              { label: 'Call ID',  value: caller.callId   },
            ].map(({ label, value }) => (
              <div key={label} style={s.infoItem}>
                <span style={s.infoLabel}>{label}</span>
                <span style={s.infoValue}>{value}</span>
              </div>
            ))}
          </div>

          <div style={s.audioBar}>
            {waveBars.map((h, i) => <span key={i} style={s.waveBar(h)} />)}
            <span style={s.audioLabel}>Audio Active &mdash; Voice Analysis Running</span>
          </div>

          <div style={s.transcriptBox}>
            {transcript.map((entry, i) => {
              const isAI = entry.speaker === 'AI'
              return (
                <div key={i} style={s.bubble(isAI)}>
                  <div style={s.bubbleHeader}>
                    <span style={s.bubbleSpeaker(isAI)}>{entry.speaker}</span>
                    <span style={s.bubbleTime}>{entry.time}</span>
                  </div>
                  <p style={s.bubbleText}>{entry.text}</p>
                </div>
              )
            })}
          </div>

          {/* Transcript input for AI analysis */}
          <div style={s.analyseSection}>
            <span style={s.analyseLabel}>Enter patient transcript or paste Whisper output</span>
            <textarea
              style={s.textarea}
              placeholder="e.g. Patient is experiencing chest pain radiating to the left arm, shortness of breath, and diaphoresis…"
              value={transcriptInput}
              onChange={e => setTranscriptInput(e.target.value)}
              disabled={analysing}
            />
            <div style={s.analyseRow}>
              {transcriptInput.trim() === '' && (
                <span style={{ fontSize: '10px', color: '#94a3b8' }}>Type or paste a transcript above</span>
              )}
              <button style={s.analyseBtn(analysing || !transcriptInput.trim())} onClick={handleAnalyse} disabled={analysing || !transcriptInput.trim()}>
                {analysing ? <><span style={s.spinnerInline}/> Analysing…</> : 'Analyse with AI →'}
              </button>
            </div>
          </div>

          <div style={s.durationBar}>
            <span style={s.durationLabel}>Call Duration</span>
            <span style={s.durationValue}>{caller.duration || '00:00:00'}</span>
          </div>
        </>
      )}
    </div>
  )
}
