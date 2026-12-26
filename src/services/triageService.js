import { ref, set } from 'firebase/database'
import { rtdb } from '../firebase/config'

const TRIAGE_API = import.meta.env.VITE_TRIAGE_API_URL

const CATEGORY_MAP = {
  'Cardiac':     'cardiac',
  'Bleeding':    'wound',
  'Wound':       'wound',
  'Allergy':     'allergy',
  'Allergic':    'allergy',
  'Respiratory': 'respiratory',
  'Breathing':   'respiratory',
  'Trauma':      'wound',
}

function buildFirebaseResult(data) {
  const confidenceMap = { cardiac: 0, allergy: 0, respiratory: 0, wound: 0 }
  data.detections.forEach(d => {
    const key = CATEGORY_MAP[d.category] || 'cardiac'
    confidenceMap[key] = Math.round(d.confidence * 100)
  })
  const primary = data.detections.reduce((a, b) =>
    a.confidence > b.confidence ? a : b
  )
  return {
    cardiac:       confidenceMap.cardiac,
    allergy:       confidenceMap.allergy,
    respiratory:   confidenceMap.respiratory,
    wound:         confidenceMap.wound,
    verdict:       primary.category,
    verdictDetail: `${primary.severity} — ${primary.payload}`,
    confidence:    Math.round(primary.confidence * 100),
    severity:      primary.severity,
    payload:       primary.payload,
    escalated:     primary.escalated,
    transcript:    data.transcript,
    detections:    data.detections,
    modelVersion:  'DistilBERT v1.0',
    timestamp:     data.timestamp || new Date().toISOString(),
  }
}

export async function runTriage(transcript, incidentId) {
  let data
  try {
    const response = await fetch(`${TRIAGE_API}/triage`, {
      method: 'POST',
      mode: 'cors',
      headers: {
        'Content-Type': 'application/json',
        'ngrok-skip-browser-warning': 'true',
      },
      body: JSON.stringify({ text: transcript, transcript: transcript }),
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('[Triage] API Error:', response.status, errorText)
      throw new Error(`API returned ${response.status}: ${errorText.slice(0, 120)}`)
    }

    data = await response.json()
    console.log('[Triage] API Response:', data)
  } catch (error) {
    console.error('[Triage] Fetch error:', error.message)
    throw error
  }

  if (!data.detections || data.detections.length === 0) {
    throw new Error('No detections returned from model')
  }

  const firebaseResult = buildFirebaseResult(data)
  await set(ref(rtdb, `ai_results/${incidentId}`), firebaseResult)
  await set(ref(rtdb, `calls/${incidentId}/transcript`), data.transcript)
  return firebaseResult
}

export function startPolling(incidentId) {
  if (!TRIAGE_API) return () => {}

  let lastTimestamp = null

  async function poll() {
    try {
      const response = await fetch(`${TRIAGE_API}/latest_result`, {
        method: 'GET',
        mode: 'cors',
        headers: { 'ngrok-skip-browser-warning': 'true' },
      })
      if (!response.ok) return

      const data = await response.json()
      if (!data || !data.detections || data.detections.length === 0) return

      // Skip if we have already written this result
      const incoming = data.timestamp || null
      if (incoming && incoming === lastTimestamp) return
      lastTimestamp = incoming

      const firebaseResult = buildFirebaseResult(data)
      await set(ref(rtdb, `ai_results/${incidentId}`), firebaseResult)
      if (data.transcript) {
        await set(ref(rtdb, `calls/${incidentId}/transcript`), data.transcript)
      }
    } catch {
      // Polling errors are silent — transient network issues should not surface to the UI
    }
  }

  const intervalId = setInterval(poll, 3000)
  return () => clearInterval(intervalId)
}
