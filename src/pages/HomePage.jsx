import { useState, useEffect, useRef } from 'react'
import { ref, onValue } from 'firebase/database'
import { rtdb } from '../firebase/config'
import { Link } from 'react-router-dom'

const NAVY  = '#0C2340'
const DARK  = '#060f1e'
const ACCENT = '#185FA5'
const RED   = '#A32D2D'

/* ── Global keyframes + responsive overrides ─────────────────────────────── */
const GLOBAL_CSS = `
  html { scroll-behavior: smooth; }
  *, *::before, *::after { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; }
  a { text-decoration: none; color: inherit; }
  button { font-family: inherit; }

  @keyframes hero-float {
    0%,100% { transform: translateY(0) rotate(0deg); }
    50%     { transform: translateY(-18px) rotate(1.5deg); }
  }
  @keyframes rotor-blur {
    0%,100% { opacity: 0.6; }
    50%     { opacity: 0.08; }
  }
  @keyframes led-blink {
    0%,100% { opacity: 1; } 50% { opacity: 0.2; }
  }
  @keyframes dash-fly {
    to { stroke-dashoffset: -16; }
  }
  @keyframes fade-up {
    from { opacity: 0; transform: translateY(28px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes ring-pulse {
    0%   { transform: scale(1); opacity: 0.6; }
    100% { transform: scale(3); opacity: 0; }
  }
  @keyframes stat-pop {
    from { opacity: 0; transform: scale(0.8); }
    to   { opacity: 1; transform: scale(1); }
  }

  .nav-link-item { transition: color 0.2s; }
  .nav-link-item:hover { color: #93c5fd !important; }
  .nav-link-scrolled:hover { color: ${ACCENT} !important; }

  .hero-btn-outline:hover { background: rgba(255,255,255,0.12) !important; }
  .hero-btn-filled:hover  { background: rgba(255,255,255,0.88) !important; }

  .step-card:hover {
    transform: translateY(-4px);
    box-shadow: 0 12px 40px rgba(12,35,64,0.15) !important;
  }
  .step-card { transition: transform 0.22s, box-shadow 0.22s; }

  .emg-card:hover  { transform: translateY(-3px); box-shadow: 0 8px 28px rgba(163,45,45,0.22) !important; }
  .emg-card  { transition: transform 0.2s, box-shadow 0.2s; }
  .call-btn:hover  { background: ${RED} !important; color: #fff !important; }
  .call-btn  { transition: background 0.18s, color 0.18s; }

  .feat-card:hover { background: ${NAVY} !important; color: #fff !important; }
  .feat-card:hover .feat-icon { background: rgba(255,255,255,0.15) !important; }
  .feat-card { transition: background 0.22s, color 0.22s; }

  .send-btn:hover { background: #1e4fa5 !important; }
  .send-btn { transition: background 0.18s; }

  .submit-btn:hover { background: #1a4fa0 !important; }
  .submit-btn { transition: background 0.18s; }

  @media (max-width: 900px) {
    .nav-links   { display: none !important; }
    .hero-inner  { flex-direction: column !important; align-items: flex-start !important; padding-top: 120px !important; }
    .hero-right  { display: none !important; }
    .steps-row   { flex-direction: column !important; align-items: center !important; }
    .step-arrow  { transform: rotate(90deg) !important; margin: 0 !important; }
    .about-inner { flex-direction: column !important; }
    .contact-inner { flex-direction: column !important; }
    .footer-cols { flex-direction: column !important; gap: 32px !important; }
  }
  @media (max-width: 640px) {
    .stats-row   { flex-wrap: wrap !important; }
    .stat-box    { min-width: 140px !important; flex: 1 1 140px !important; }
    .emg-grid    { grid-template-columns: 1fr !important; }
    .hero-title  { font-size: 36px !important; line-height: 1.2 !important; }
  }
`

/* ── Live Firebase stats ──────────────────────────────────────────────────── */
function useStats() {
  const [stats, setStats] = useState({ total: 0, active: 0, lives: 0, ready: false })
  useEffect(() => {
    let incRaw = null, droneRaw = null
    function compute() {
      const incs   = incRaw   ? Object.values(incRaw)   : []
      const drones = droneRaw ? Object.values(droneRaw) : []
      const active = drones.filter(d => {
        const s = (d.status || '').toLowerCase().replace(/_/g, ' ')
        return s.includes('en route') || s.includes('active') || s.includes('dispatch')
      }).length
      const lives = incs.filter(i => {
        const s = (i.status || '').toLowerCase()
        return s === 'resolved' || s === 'closed'
      }).length
      setStats({ total: incs.length, active, lives, ready: true })
    }
    const u1 = onValue(ref(rtdb, '/incidents'), s => { incRaw   = s.val(); compute() })
    const u2 = onValue(ref(rtdb, '/drones'),    s => { droneRaw = s.val(); compute() })
    return () => { u1(); u2() }
  }, [])
  return stats
}

/* ── Hero drone SVG ──────────────────────────────────────────────────────── */
function DroneSVG() {
  const arms   = [[140,140,64,64],[140,140,216,64],[140,140,64,216],[140,140,216,216]]
  const rotors = [[64,64,0],[216,64,0.1],[64,216,0.05],[216,216,0.15]]
  return (
    <svg width="280" height="280" viewBox="0 0 280 280"
      style={{ animation: 'hero-float 3.5s ease-in-out infinite',
               filter: 'drop-shadow(0 24px 48px rgba(59,130,246,0.4))' }}>
      {/* Arms */}
      {arms.map(([x1,y1,x2,y2], i) => (
        <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
          stroke="rgba(255,255,255,0.82)" strokeWidth="7" strokeLinecap="round"/>
      ))}
      {/* Rotor discs */}
      {rotors.map(([cx,cy,delay], i) => (
        <g key={i}>
          <ellipse cx={cx} cy={cy} rx="32" ry="10"
            fill="rgba(147,197,253,0.08)" stroke="rgba(255,255,255,0.55)" strokeWidth="1.5"
            style={{ animation: `rotor-blur 0.35s linear infinite`, animationDelay: `${delay}s`,
                     transformOrigin: `${cx}px ${cy}px` }}/>
          <circle cx={cx} cy={cy} r="4.5" fill="rgba(255,255,255,0.9)"/>
        </g>
      ))}
      {/* Body */}
      <rect x="114" y="114" width="52" height="52" rx="11" fill="white" opacity="0.97"/>
      {/* Medical cross */}
      <rect x="135" y="120" width="10" height="40" rx="3" fill={RED}/>
      <rect x="120" y="135" width="40" height="10" rx="3" fill={RED}/>
      {/* LED */}
      <circle cx="140" cy="140" r="5.5" fill="#3b82f6"
        style={{ animation: 'led-blink 1.4s ease-in-out infinite' }}/>
      {/* Signal ring below */}
      <circle cx="140" cy="262" r="5" fill="rgba(255,255,255,0.25)"
        style={{ animation: 'ring-pulse 2.2s ease-out infinite' }}/>
      <circle cx="140" cy="262" r="5" fill="rgba(255,255,255,0.15)"
        style={{ animation: 'ring-pulse 2.2s ease-out infinite', animationDelay: '0.7s' }}/>
    </svg>
  )
}

/* ── KL Live Map SVG ─────────────────────────────────────────────────────── */
function MapSVG() {
  const hospitals = [
    { x: 278, y: 198, label: 'HKL' },
    { x: 148, y: 272, label: 'UMMC' },
    { x: 518, y: 158, label: 'Hosp. Ampang' },
  ]
  const drones = [
    { x: 348, y: 338, c: '#22c55e', id: 'D-04', delay: '0s'    },
    { x: 178, y: 175, c: '#22c55e', id: 'D-01', delay: '0.6s'  },
    { x: 448, y: 295, c: '#f97316', id: 'D-03', delay: '0.3s'  },
    { x: 452, y: 112, c: '#3b82f6', id: 'D-06', delay: '0.9s'  },
    { x:  98, y: 202, c: '#22c55e', id: 'D-02', delay: '0.15s' },
    { x: 258, y:  82, c: '#3b82f6', id: 'D-05', delay: '0.45s' },
  ]
  const paths = [
    { x1: 348, y1: 338, x2: 278, y2: 198 },
    { x1: 258, y1:  82, x2: 148, y2: 272 },
  ]
  return (
    <svg viewBox="0 0 640 400" style={{ width: '100%', height: '400px', display: 'block', borderRadius: '10px' }}>
      <rect width="640" height="400" fill="#08111e"/>
      {/* Grid */}
      {[80,160,240,320,400,480,560].map(x =>
        <line key={x} x1={x} y1="0" x2={x} y2="400" stroke="#0e1f35" strokeWidth="1"/>)}
      {[80,160,240,320].map(y =>
        <line key={y} x1="0" y1={y} x2="640" y2={y} stroke="#0e1f35" strokeWidth="1"/>)}
      {/* Major roads */}
      <line x1="0" y1="198" x2="640" y2="198" stroke="#152840" strokeWidth="3"/>
      <line x1="320" y1="0" x2="320" y2="400" stroke="#152840" strokeWidth="3"/>
      <line x1="0" y1="110" x2="640" y2="288" stroke="#111e30" strokeWidth="2"/>
      <line x1="0" y1="288" x2="640" y2="110" stroke="#111e30" strokeWidth="2"/>
      {/* Klang River */}
      <path d="M 0 218 Q 100 200 210 222 Q 295 238 375 215 Q 480 190 640 210"
        fill="none" stroke="#0f3352" strokeWidth="12" opacity="0.8"/>
      {/* Active flight paths */}
      {paths.map((p, i) => (
        <line key={i} x1={p.x1} y1={p.y1} x2={p.x2} y2={p.y2}
          stroke="#3b82f6" strokeWidth="2" strokeDasharray="10 5"
          style={{ animation: 'dash-fly 0.9s linear infinite' }} opacity="0.75"/>
      ))}
      {/* Hospital markers */}
      {hospitals.map(h => (
        <g key={h.label} transform={`translate(${h.x},${h.y})`}>
          <circle r="13" fill="#1d4ed8" opacity="0.9"/>
          <circle r="13" fill="transparent" stroke="#60a5fa" strokeWidth="1.5" opacity="0.6"/>
          <text textAnchor="middle" y="5" fill="white" fontSize="12" fontWeight="bold">H</text>
          <text x="18" y="5" fill="#64748b" fontSize="9" fontWeight="600">{h.label}</text>
        </g>
      ))}
      {/* Drone markers with SVG animate pulse */}
      {drones.map(d => (
        <g key={d.id} transform={`translate(${d.x},${d.y})`}>
          <circle r="5" fill={d.c} opacity="0.25">
            <animate attributeName="r" from="5" to="22" dur="2s"
              begin={d.delay} repeatCount="indefinite"/>
            <animate attributeName="opacity" from="0.4" to="0" dur="2s"
              begin={d.delay} repeatCount="indefinite"/>
          </circle>
          <circle r="5" fill={d.c} opacity="0.15">
            <animate attributeName="r" from="5" to="14" dur="2s"
              begin={d.delay} repeatCount="indefinite"/>
            <animate attributeName="opacity" from="0.6" to="0" dur="2s"
              begin={d.delay} repeatCount="indefinite"/>
          </circle>
          <circle r="5" fill={d.c}/>
          <text y="-10" textAnchor="middle" fill="rgba(255,255,255,0.65)"
            fontSize="8" fontWeight="600">{d.id}</text>
        </g>
      ))}
      {/* Legend */}
      {[['#1d4ed8','Hospital'],['#22c55e','Standby'],['#3b82f6','En Route'],['#f97316','Returning']].map(([c,l],i) => (
        <g key={l} transform={`translate(${16 + i * 148},378)`}>
          <circle r="5" fill={c}/>
          <text x="10" y="4" fill="#64748b" fontSize="10">{l}</text>
        </g>
      ))}
    </svg>
  )
}

/* ── AI Assistant chat ───────────────────────────────────────────────────── */
const SYSTEM_PROMPT = 'You are MediTriage AI Assistant, a helpful emergency medical information assistant. Provide clear, calm first-aid guidance. Always remind users to call 999 for real emergencies. Do not diagnose — only provide general first aid information. Keep responses concise and practical.'

function AIAssistant() {
  const [msgs, setMsgs]       = useState([
    { role: 'assistant', text: "Hello! I'm the MediTriage AI Assistant. I can provide general first-aid guidance. Remember — for real emergencies, always call 999 immediately." },
  ])
  const [input,   setInput]   = useState('')
  const [busy,    setBusy]    = useState(false)
  const bottomRef             = useRef(null)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  async function send(e) {
    e.preventDefault()
    const text = input.trim()
    if (!text || busy) return
    setInput('')
    setMsgs(prev => [...prev, { role: 'user', text }])
    setBusy(true)
    try {
      const history = msgs.map(m => ({ role: m.role, content: m.text }))
      const res = await fetch('/api/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',



        },
        body: JSON.stringify({
          model: 'claude-sonnet-4-6',
          max_tokens: 1024,
          system: SYSTEM_PROMPT,
          messages: [...history, { role: 'user', content: text }],
        }),
      })
      if (!res.ok) throw new Error(res.status)
      const data = await res.json()
      const reply = data.content?.[0]?.text || "I couldn't process that. For emergencies, call 999."
      setMsgs(prev => [...prev, { role: 'assistant', text: reply }])
    } catch {
      setMsgs(prev => [...prev, { role: 'assistant', text: 'Connection error. For real emergencies, call 999 immediately.' }])
    } finally {
      setBusy(false)
    }
  }

  return (
    <section id="assistant" style={{ background: NAVY, padding: '80px 0' }}>
      <div style={{ maxWidth: '780px', margin: '0 auto', padding: '0 24px' }}>
        {/* Heading */}
        <div style={{ textAlign: 'center', marginBottom: '36px' }}>
          <span style={{ fontSize: '12px', fontWeight: '700', color: '#60a5fa', textTransform: 'uppercase', letterSpacing: '2px' }}>
            AI-Powered
          </span>
          <h2 style={{ margin: '8px 0 12px', fontSize: '36px', fontWeight: '800', color: '#fff' }}>
            Ask MediTriage AI
          </h2>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: '15px' }}>
            General first-aid guidance, available 24/7. Not a substitute for emergency services.
          </p>
        </div>

        {/* Disclaimer banner */}
        <div style={{
          background: 'rgba(163,45,45,0.25)', border: '1px solid rgba(239,68,68,0.4)',
          borderRadius: '8px', padding: '10px 16px', marginBottom: '20px',
          display: 'flex', alignItems: 'center', gap: '10px',
        }}>
          <span style={{ fontSize: '16px' }}>🚨</span>
          <span style={{ fontSize: '12px', color: '#fca5a5', fontWeight: '600' }}>
            For real emergencies always call 999. This AI provides general information only and cannot diagnose conditions.
          </span>
        </div>

        {/* Chat window */}
        <div style={{
          background: '#0a1628', borderRadius: '12px', overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
        }}>
          {/* Messages */}
          <div style={{
            height: '380px', overflowY: 'auto', padding: '20px',
            display: 'flex', flexDirection: 'column', gap: '14px',
          }}>
            {msgs.map((m, i) => {
              const isAI = m.role === 'assistant'
              return (
                <div key={i} style={{ display: 'flex', justifyContent: isAI ? 'flex-start' : 'flex-end' }}>
                  {isAI && (
                    <div style={{
                      width: '28px', height: '28px', borderRadius: '50%', background: ACCENT,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '12px', flexShrink: 0, marginRight: '10px', marginTop: '2px',
                    }}>🧠</div>
                  )}
                  <div style={{
                    maxWidth: '78%',
                    background: isAI ? 'rgba(255,255,255,0.06)' : ACCENT,
                    borderRadius: isAI ? '4px 14px 14px 14px' : '14px 4px 14px 14px',
                    padding: '10px 14px',
                  }}>
                    <p style={{ margin: 0, fontSize: '13px', color: isAI ? '#e2e8f0' : '#fff', lineHeight: '1.55' }}>
                      {m.text}
                    </p>
                  </div>
                </div>
              )
            })}
            {busy && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>🧠</div>
                <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: '4px 14px 14px 14px', padding: '10px 16px' }}>
                  <span style={{ display: 'inline-flex', gap: '4px' }}>
                    {[0,1,2].map(i => (
                      <span key={i} style={{
                        width: '6px', height: '6px', borderRadius: '50%', background: '#60a5fa',
                        animation: 'led-blink 1s ease-in-out infinite',
                        animationDelay: `${i * 0.2}s`,
                        display: 'inline-block',
                      }}/>
                    ))}
                  </span>
                </div>
              </div>
            )}
            <div ref={bottomRef}/>
          </div>

          {/* Input */}
          <form onSubmit={send} style={{
            display: 'flex', gap: '0', borderTop: '1px solid rgba(255,255,255,0.08)',
          }}>
            <input
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="Ask about first aid, symptoms, or emergencies…"
              disabled={busy}
              style={{
                flex: 1, padding: '16px 20px', background: 'rgba(255,255,255,0.04)',
                border: 'none', outline: 'none', color: '#e2e8f0', fontSize: '14px',
              }}
            />
            <button type="submit" disabled={busy || !input.trim()} className="send-btn" style={{
              padding: '16px 24px', background: busy ? '#334155' : ACCENT, color: '#fff',
              border: 'none', cursor: busy ? 'not-allowed' : 'pointer', fontSize: '13px',
              fontWeight: '700', whiteSpace: 'nowrap',
            }}>
              {busy ? '…' : 'Send ↵'}
            </button>
          </form>
        </div>
      </div>
    </section>
  )
}

/* ── Emergency numbers data ───────────────────────────────────────────────── */
const EMG = [
  { icon: '🚨', name: 'Police, Fire & Ambulance', number: '999',           desc: 'Malaysia National Emergency Line' },
  { icon: '📱', name: 'Alternative Emergency',     number: '112',           desc: 'GSM mobile emergency number' },
  { icon: '🏥', name: 'Demo Hospital A',     number: 'Demo A',  desc: 'Example location' },
  { icon: '⚕️', name: 'Demo Hospital B',            number: 'Demo B',  desc: 'Example location' },
  { icon: '☣️', name: 'Poison Control Centre',     number: 'Demo C',  desc: 'Toll-free, available 24 hours' },
]

/* ── How It Works steps ──────────────────────────────────────────────────── */
const STEPS = [
  { n: '01', icon: '📞', title: '999 Call Received',  desc: 'Caller dials emergency number. MediTriage intercepts and begins AI-assisted intake immediately.' },
  { n: '02', icon: '🧠', title: 'AI Analysis',        desc: 'Whisper transcribes the call in real time. Disease classification model identifies cardiac event, allergy, or trauma.' },
  { n: '03', icon: '🚁', title: 'Drone Dispatched',   desc: 'The nearest drone hub automatically loads the correct medical kit and launches within 90 seconds of the call.' },
  { n: '04', icon: '💊', title: 'Help Arrives',       desc: 'Drone delivers medication before ambulances arrive. On-site AI guidance walks bystanders through first aid.' },
]

/* ── HomePage ─────────────────────────────────────────────────────────────── */
export default function HomePage() {
  const stats   = useStats()
  const [scrolled, setScrolled] = useState(false)
  const [formData, setFormData] = useState({ name: '', email: '', message: '' })
  const [formSent, setFormSent] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 60)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  function handleFormSubmit(e) {
    e.preventDefault()
    setFormSent(true)
    setFormData({ name: '', email: '', message: '' })
    setTimeout(() => setFormSent(false), 5000)
  }

  const navTextColor = scrolled ? NAVY : '#fff'
  const navLinkClass = scrolled ? 'nav-link-item nav-link-scrolled' : 'nav-link-item'

  return (
    <>
      <style>{GLOBAL_CSS}</style>

      {/* ── Fixed Navbar ──────────────────────────────────────────────── */}
      <div style={{position:"fixed",bottom:0,left:0,zIndex:9999,background:"#10253a",color:"white",padding:"6px 12px",fontSize:12}}>Student simulation · No emergency services connected</div>
      <nav style={{
        position: 'fixed', top: 0, left: 0, right: 0, zIndex: 1000, height: '64px',
        display: 'flex', alignItems: 'center', padding: '0 40px',
        justifyContent: 'space-between',
        background: scrolled ? 'rgba(255,255,255,0.97)' : 'rgba(12,35,64,0.2)',
        backdropFilter: scrolled ? 'blur(12px)' : 'blur(4px)',
        boxShadow: scrolled ? '0 2px 20px rgba(12,35,64,0.12)' : 'none',
        transition: 'background 0.3s, box-shadow 0.3s',
      }}>
        {/* Logo */}
        <a href="#" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '32px', height: '32px', borderRadius: '8px',
            background: scrolled ? NAVY : '#fff',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: '16px', fontWeight: '900', color: scrolled ? '#fff' : NAVY,
          }}>+</div>
          <span style={{ fontSize: '20px', fontWeight: '800', color: navTextColor, letterSpacing: '-0.5px' }}>
            MediTriage
          </span>
        </a>

        {/* Nav links */}
        <div className="nav-links" style={{ display: 'flex', alignItems: 'center', gap: '32px' }}>
          {[
            ['Home', '#'],
            ['About Us', '#about'],
            ['How It Works', '#how-it-works'],
            ['Demo Directory', '#emergency'],
            ['Contact Us', '#contact'],
          ].map(([label, href]) => (
            <a key={label} href={href} className={navLinkClass}
              style={{ fontSize: '14px', fontWeight: '500', color: navTextColor }}>
              {label}
            </a>
          ))}
        </div>

        {/* Staff Login button */}
        <Link to="/login" style={{
          padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: '700',
          background: scrolled ? NAVY : 'rgba(255,255,255,0.15)',
          color: '#fff', border: scrolled ? 'none' : '1px solid rgba(255,255,255,0.4)',
          backdropFilter: 'blur(4px)',
          transition: 'background 0.2s',
        }}>
          Staff Login →
        </Link>
      </nav>

      {/* ── Section 1: Hero ───────────────────────────────────────────── */}
      <section style={{
        minHeight: '100vh',
        background: `linear-gradient(135deg, ${NAVY} 0%, #142d52 55%, #0d2340 100%)`,
        backgroundImage: `linear-gradient(135deg, ${NAVY} 0%, #142d52 55%, #0d2340 100%), radial-gradient(rgba(255,255,255,0.03) 1px, transparent 1px)`,
        backgroundSize: 'auto, 30px 30px',
        position: 'relative', overflow: 'hidden',
      }}>
        {/* Decorative blobs */}
        <div style={{ position: 'absolute', top: '10%', right: '5%', width: '520px', height: '520px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(24,95,165,0.25) 0%, transparent 70%)', pointerEvents: 'none' }}/>
        <div style={{ position: 'absolute', bottom: '-10%', left: '10%', width: '380px', height: '380px', borderRadius: '50%', background: 'radial-gradient(circle, rgba(59,130,246,0.12) 0%, transparent 70%)', pointerEvents: 'none' }}/>

        <div className="hero-inner" style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 40px', minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '40px' }}>
          {/* Left: text */}
          <div style={{ maxWidth: '580px', animation: 'fade-up 0.8s ease both' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.35)', borderRadius: '20px', padding: '6px 14px', marginBottom: '24px' }}>
              <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: '#ef4444', display: 'inline-block', animation: 'led-blink 1.2s ease-in-out infinite' }}/>
              <span style={{ fontSize: '11px', fontWeight: '700', color: '#fca5a5', textTransform: 'uppercase', letterSpacing: '1.5px' }}>
                Live Emergency Network
              </span>
            </div>

            <h1 className="hero-title" style={{ margin: '0 0 20px', fontSize: '54px', fontWeight: '900', color: '#fff', lineHeight: '1.1', letterSpacing: '-1px' }}>
              AI-Powered<br/>
              <span style={{ color: '#60a5fa' }}>Emergency</span> Response
            </h1>

            <p style={{ margin: '0 0 36px', fontSize: '18px', color: '#94a3b8', lineHeight: '1.65', maxWidth: '480px' }}>
              999 calls analysed by AI in seconds. Life-saving medication delivered by drone before ambulances arrive.
            </p>

            <div className="hero-btns" style={{ display: 'flex', gap: '14px', flexWrap: 'wrap' }}>
              <a href="#how-it-works" className="hero-btn-outline" style={{
                padding: '14px 28px', borderRadius: '10px', fontSize: '15px', fontWeight: '700',
                color: '#fff', border: '2px solid rgba(255,255,255,0.5)',
                background: 'transparent', cursor: 'pointer',
              }}>
                See How It Works
              </a>
              <Link to="/login" className="hero-btn-filled" style={{
                padding: '14px 28px', borderRadius: '10px', fontSize: '15px', fontWeight: '700',
                color: NAVY, background: '#fff', cursor: 'pointer',
              }}>
                Staff Login →
              </Link>
            </div>

            {/* Quick stats */}
            <div style={{ display: 'flex', gap: '32px', marginTop: '48px', paddingTop: '32px', borderTop: '1px solid rgba(255,255,255,0.1)' }}>
              {[
                ['< 90s', 'Drone Launch Time'],
                ['99.2%', 'AI Accuracy'],
                ['24/7', 'Monitoring'],
              ].map(([val, label]) => (
                <div key={label}>
                  <div style={{ fontSize: '24px', fontWeight: '800', color: '#60a5fa' }}>{val}</div>
                  <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '500', marginTop: '2px' }}>{label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: drone SVG */}
          <div className="hero-right" style={{ position: 'relative', flexShrink: 0 }}>
            <div style={{ position: 'absolute', inset: '-60px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.06)' }}/>
            <div style={{ position: 'absolute', inset: '-30px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.08)', background: 'radial-gradient(circle, rgba(24,95,165,0.18) 0%, transparent 70%)' }}/>
            <DroneSVG />
          </div>
        </div>

        {/* Scroll cue */}
        <div style={{ position: 'absolute', bottom: '32px', left: '50%', transform: 'translateX(-50%)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', opacity: 0.5 }}>
          <span style={{ fontSize: '10px', color: '#fff', textTransform: 'uppercase', letterSpacing: '2px', fontWeight: '600' }}>Scroll</span>
          <div style={{ width: '1px', height: '40px', background: 'linear-gradient(to bottom, rgba(255,255,255,0.6), transparent)' }}/>
        </div>
      </section>

      {/* ── Section 2: Live Stats Bar ──────────────────────────────────── */}
      <section style={{ background: DARK, padding: '48px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <p style={{ textAlign: 'center', fontSize: '11px', color: '#334155', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '2px', marginBottom: '32px' }}>
            Live Network Statistics — Updated in Real Time
          </p>
          <div className="stats-row" style={{ display: 'flex', justifyContent: 'center', gap: '0' }}>
            {[
              { val: stats.total,  label: 'Incidents Today',    icon: '🚨', color: '#f87171' },
              { val: stats.active, label: 'Active Drones',       icon: '🚁', color: '#fbbf24' },
              { val: '4m 22s',     label: 'Avg Response Time',   icon: '⏱',  color: '#34d399' },
              { val: stats.lives,  label: 'Lives Assisted',      icon: '❤️', color: '#60a5fa' },
            ].map(({ val, label, icon, color }, i, arr) => (
              <div key={label} className="stat-box" style={{
                flex: 1, textAlign: 'center', padding: '20px 16px',
                borderRight: i < arr.length - 1 ? '1px solid rgba(255,255,255,0.06)' : 'none',
                animation: stats.ready ? `stat-pop 0.5s ease ${i * 0.1}s both` : 'none',
              }}>
                <div style={{ fontSize: '28px', marginBottom: '6px' }}>{icon}</div>
                <div style={{ fontSize: '42px', fontWeight: '900', color, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>
                  {val}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', fontWeight: '600', marginTop: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  {label}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 3: How It Works ────────────────────────────────────── */}
      <section id="how-it-works" style={{ background: '#fff', padding: '100px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '64px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: ACCENT, textTransform: 'uppercase', letterSpacing: '2px' }}>
              The Process
            </span>
            <h2 style={{ margin: '10px 0 14px', fontSize: '40px', fontWeight: '800', color: NAVY }}>
              How MediTriage Works
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '16px', maxWidth: '520px', marginLeft: 'auto', marginRight: 'auto' }}>
              From the moment a 999 call is made to medication on-site — in under 5 minutes.
            </p>
          </div>

          <div className="steps-row" style={{ display: 'flex', alignItems: 'flex-start', gap: '8px' }}>
            {STEPS.map((step, i) => (
              <>
                <div key={step.n} className="step-card" style={{
                  flex: 1, background: '#f8fafd', borderRadius: '14px', padding: '28px 24px',
                  border: '1px solid #e8ecf4', textAlign: 'center',
                  boxShadow: '0 2px 12px rgba(12,35,64,0.06)',
                }}>
                  <div style={{
                    width: '52px', height: '52px', borderRadius: '50%',
                    background: NAVY, color: '#fff',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '13px', fontWeight: '800', margin: '0 auto 16px',
                    letterSpacing: '0.5px',
                  }}>
                    {step.n}
                  </div>
                  <div style={{ fontSize: '32px', marginBottom: '12px' }}>{step.icon}</div>
                  <h3 style={{ margin: '0 0 10px', fontSize: '16px', fontWeight: '800', color: NAVY }}>
                    {step.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: '13px', color: '#6b7a99', lineHeight: '1.6' }}>
                    {step.desc}
                  </p>
                </div>
                {i < STEPS.length - 1 && (
                  <div className="step-arrow" style={{ fontSize: '22px', color: '#cbd5e1', paddingTop: '60px', flexShrink: 0 }}>→</div>
                )}
              </>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 4: Live Map ────────────────────────────────────────── */}
      <section id="map" style={{ background: '#0a1628', padding: '100px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '48px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#60a5fa', textTransform: 'uppercase', letterSpacing: '2px' }}>
              Real-Time Coverage
            </span>
            <h2 style={{ margin: '10px 0 12px', fontSize: '40px', fontWeight: '800', color: '#fff' }}>
              Live Drone Network
            </h2>
            <p style={{ margin: 0, color: '#64748b', fontSize: '15px' }}>
              Simulation of 6 drones across Kuala Lumpur, covering a 15 km radius from each hub.
            </p>
          </div>
          <MapSVG />
        </div>
      </section>

      {/* ── Section 5: Demo Directory ───────────────────────────────── */}
      <section id="emergency" style={{ background: '#1a0808', padding: '100px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '56px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#fca5a5', textTransform: 'uppercase', letterSpacing: '2px' }}>
              In An Emergency
            </span>
            <h2 style={{ margin: '10px 0 12px', fontSize: '40px', fontWeight: '800', color: '#fff' }}>
              Emergency Contact Numbers
            </h2>
            <p style={{ margin: 0, color: '#6b7280', fontSize: '15px' }}>
              Save these numbers. Every second counts.
            </p>
          </div>

          <div className="emg-grid" style={{
            display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px',
          }}>
            {EMG.map(e => (
              <div key={e.number} className="emg-card" style={{
                background: '#240d0d', border: '1px solid rgba(163,45,45,0.35)',
                borderRadius: '12px', padding: '24px 20px',
                boxShadow: '0 4px 16px rgba(0,0,0,0.3)',
              }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>{e.icon}</div>
                <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '4px' }}>
                  {e.name}
                </div>
                <div style={{ fontSize: '26px', fontWeight: '900', color: '#fca5a5', letterSpacing: '-0.5px', marginBottom: '6px', fontVariantNumeric: 'tabular-nums' }}>
                  {e.number}
                </div>
                <div style={{ fontSize: '11px', color: '#6b7280', marginBottom: '16px' }}>{e.desc}</div>
                <span>Simulation only · Calling disabled</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Section 6: About Us ────────────────────────────────────────── */}
      <section id="about" style={{ background: '#fff', padding: '100px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div className="about-inner" style={{ display: 'flex', gap: '72px', alignItems: 'flex-start' }}>
            {/* Left */}
            <div style={{ flex: 1 }}>
              <span style={{ fontSize: '12px', fontWeight: '700', color: ACCENT, textTransform: 'uppercase', letterSpacing: '2px' }}>
                Our Mission
              </span>
              <h2 style={{ margin: '12px 0 20px', fontSize: '38px', fontWeight: '800', color: NAVY, lineHeight: '1.15' }}>
                About MediTriage
              </h2>
              <p style={{ fontSize: '16px', color: '#475569', lineHeight: '1.8', marginBottom: '18px' }}>
                MediTriage is a final-year graduate design project exploring the intersection of AI and emergency medicine in Malaysia. Our system aims to reduce the critical gap between a 999 call and the arrival of life-saving treatment.
              </p>
              <p style={{ fontSize: '16px', color: '#475569', lineHeight: '1.8', marginBottom: '18px' }}>
                Using <strong style={{ color: NAVY }}>Whisper speech recognition</strong>, the platform transcribes emergency calls in real time. A fine-tuned disease classification model then identifies conditions such as <strong style={{ color: NAVY }}>cardiac events, allergic reactions, respiratory distress</strong>, and traumatic wounds with over 99% accuracy.
              </p>
              <p style={{ fontSize: '16px', color: '#475569', lineHeight: '1.8' }}>
                Once classified, the nearest autonomous drone hub is activated — loading the correct medical kit and launching within 90 seconds. A live doctor dashboard allows medical professionals to monitor, approve, and override AI decisions in real time.
              </p>

              <div style={{ display: 'flex', gap: '16px', marginTop: '32px', flexWrap: 'wrap' }}>
                {[['99.2%', 'AI Accuracy'],['< 90s', 'Drone Launch'],['15 km', 'Coverage Radius']].map(([v, l]) => (
                  <div key={l} style={{ background: '#f0f4f8', borderRadius: '10px', padding: '14px 20px', textAlign: 'center' }}>
                    <div style={{ fontSize: '22px', fontWeight: '800', color: NAVY }}>{v}</div>
                    <div style={{ fontSize: '11px', color: '#6b7a99', fontWeight: '600', marginTop: '2px' }}>{l}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: feature cards */}
            <div className="feature-cards" style={{ display: 'flex', flexDirection: 'column', gap: '16px', minWidth: '320px' }}>
              {[
                { icon: '🧠', title: 'AI Classification', color: '#eef2ff', iconBg: '#6366f1', desc: 'Whisper + custom NLP identifies cardiac events, allergic reactions, and traumatic wounds from caller speech.' },
                { icon: '🚁', title: 'Drone Delivery',    color: '#ecfdf5', iconBg: '#10b981', desc: 'Autonomous drones carry AED, Aspirin, Epi-pen, oxygen masks, and first-aid kits to the scene.' },
                { icon: '📊', title: 'Real-Time Monitoring', color: '#eff6ff', iconBg: '#3b82f6', desc: 'Doctors monitor live call transcripts, AI verdicts, and drone status from a unified command dashboard.' },
              ].map(f => (
                <div key={f.title} className="feat-card" style={{
                  display: 'flex', gap: '16px', alignItems: 'flex-start',
                  background: f.color, borderRadius: '12px', padding: '20px',
                  border: '1px solid rgba(0,0,0,0.05)', cursor: 'default',
                }}>
                  <div className="feat-icon" style={{
                    width: '44px', height: '44px', borderRadius: '10px',
                    background: f.iconBg, display: 'flex', alignItems: 'center',
                    justifyContent: 'center', fontSize: '20px', flexShrink: 0,
                  }}>
                    {f.icon}
                  </div>
                  <div>
                    <h4 style={{ margin: '0 0 6px', fontSize: '15px', fontWeight: '700', color: NAVY }}>{f.title}</h4>
                    <p style={{ margin: 0, fontSize: '13px', color: '#6b7a99', lineHeight: '1.55' }}>{f.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 7: AI Assistant ────────────────────────────────────── */}
      <AIAssistant />

      {/* ── Section 8: Contact Us ──────────────────────────────────────── */}
      <section id="contact" style={{ background: '#f0f4f8', padding: '100px 40px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div style={{ textAlign: 'center', marginBottom: '56px' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: ACCENT, textTransform: 'uppercase', letterSpacing: '2px' }}>
              Get In Touch
            </span>
            <h2 style={{ margin: '10px 0 12px', fontSize: '40px', fontWeight: '800', color: NAVY }}>
              Contact Us
            </h2>
          </div>

          <div className="contact-inner" style={{ display: 'flex', gap: '60px', alignItems: 'flex-start' }}>
            {/* Form */}
            <div style={{ flex: 1 }}>
              {formSent ? (
                <div style={{ background: '#dcfce7', border: '1px solid #86efac', borderRadius: '12px', padding: '32px', textAlign: 'center' }}>
                  <div style={{ fontSize: '40px', marginBottom: '12px' }}>✓</div>
                  <h3 style={{ margin: '0 0 8px', color: '#166534', fontWeight: '800' }}>Message Sent!</h3>
                  <p style={{ margin: 0, color: '#166534' }}>We'll get back to you within 24 hours.</p>
                </div>
              ) : (
                <form onSubmit={handleFormSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  {[
                    { key: 'name',    label: 'Full Name',       type: 'text',  placeholder: 'Demo User' },
                    { key: 'email',   label: 'Email Address',   type: 'email', placeholder: 'demo@example.org' },
                  ].map(f => (
                    <div key={f.key}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: NAVY, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                        {f.label}
                      </label>
                      <input type={f.type} required placeholder={f.placeholder}
                        value={formData[f.key]}
                        onChange={e => setFormData(p => ({ ...p, [f.key]: e.target.value }))}
                        style={{
                          width: '100%', padding: '12px 16px', border: '1.5px solid #d0d8e8',
                          borderRadius: '8px', fontSize: '14px', color: NAVY,
                          background: '#fff', outline: 'none',
                        }}
                      />
                    </div>
                  ))}
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: NAVY, textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '6px' }}>
                      Message
                    </label>
                    <textarea required rows={5} placeholder="Your message…"
                      value={formData.message}
                      onChange={e => setFormData(p => ({ ...p, message: e.target.value }))}
                      style={{
                        width: '100%', padding: '12px 16px', border: '1.5px solid #d0d8e8',
                        borderRadius: '8px', fontSize: '14px', color: NAVY,
                        background: '#fff', resize: 'vertical', outline: 'none', fontFamily: 'inherit',
                      }}
                    />
                  </div>
                  <button type="submit" className="submit-btn" style={{
                    padding: '14px', borderRadius: '8px', border: 'none',
                    background: NAVY, color: '#fff', fontSize: '15px', fontWeight: '700', cursor: 'pointer',
                  }}>
                    Send Message →
                  </button>
                </form>
              )}
            </div>

            {/* Contact info */}
            <div style={{ minWidth: '280px' }}>
              <h3 style={{ margin: '0 0 28px', fontSize: '18px', fontWeight: '700', color: NAVY }}>Contact Information</h3>
              {[
                { icon: '✉️', label: 'Email',   value: 'demo@example.org' },
                { icon: '📞', label: 'Phone',   value: 'Demo number' },
                { icon: '📍', label: 'Address', value: 'Demo location, Kuala Lumpur' },
              ].map(item => (
                <div key={item.label} style={{ display: 'flex', gap: '14px', marginBottom: '24px', alignItems: 'flex-start' }}>
                  <div style={{
                    width: '40px', height: '40px', borderRadius: '10px', background: '#e8eef5',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '18px', flexShrink: 0,
                  }}>
                    {item.icon}
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '600', textTransform: 'uppercase', letterSpacing: '0.5px', marginBottom: '3px' }}>{item.label}</div>
                    <div style={{ fontSize: '14px', color: NAVY, fontWeight: '600' }}>{item.value}</div>
                  </div>
                </div>
              ))}

              <div style={{ marginTop: '32px', padding: '20px', background: 'rgba(163,45,45,0.08)', border: '1px solid rgba(163,45,45,0.2)', borderRadius: '10px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <span style={{ fontSize: '16px' }}>🚨</span>
                  <span style={{ fontSize: '13px', fontWeight: '800', color: RED }}>Medical Emergency?</span>
                </div>
                <p style={{ margin: 0, fontSize: '13px', color: '#6b7280', lineHeight: '1.5' }}>
                  Do not contact us — call <strong style={{ color: RED, fontSize: '15px' }}>999</strong> immediately.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 9: Footer ──────────────────────────────────────────── */}
      <footer style={{ background: DARK, padding: '60px 40px 32px' }}>
        <div style={{ maxWidth: '1100px', margin: '0 auto' }}>
          <div className="footer-cols" style={{ display: 'flex', gap: '60px', marginBottom: '48px' }}>
            {/* Logo + tagline */}
            <div style={{ flex: 1.5 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '14px' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '8px', background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '16px', fontWeight: '900', color: NAVY }}>+</div>
                <span style={{ fontSize: '20px', fontWeight: '800', color: '#fff', letterSpacing: '-0.5px' }}>MediTriage</span>
              </div>
              <p style={{ fontSize: '13px', color: '#475569', lineHeight: '1.7', maxWidth: '280px', margin: 0 }}>
                AI-powered emergency response system. Bridging the gap between 999 calls and life-saving treatment through drone delivery.
              </p>
            </div>

            {/* Quick links */}
            <div>
              <h4 style={{ margin: '0 0 16px', fontSize: '11px', fontWeight: '700', color: '#334155', textTransform: 'uppercase', letterSpacing: '1.5px' }}>Quick Links</h4>
              {[['Home','#'],['How It Works','#how-it-works'],['Live Map','#map'],['Demo Directory','#emergency'],['About Us','#about'],['Contact','#contact']].map(([l, h]) => (
                <a key={l} href={h} style={{ display: 'block', fontSize: '13px', color: '#475569', marginBottom: '8px', transition: 'color 0.2s' }}
                  onMouseEnter={e => e.target.style.color = '#94a3b8'}
                  onMouseLeave={e => e.target.style.color = '#475569'}>{l}</a>
              ))}
            </div>

            {/* Emergency */}
            <div>
              <h4 style={{ margin: '0 0 16px', fontSize: '11px', fontWeight: '700', color: '#334155', textTransform: 'uppercase', letterSpacing: '1.5px' }}>Emergency</h4>
              {[['🚨 999','Police, Fire & Ambulance'],['📱 112','Alternative emergency'],['🏥 Demo A','Demo Hospital A']].map(([num, label]) => (
                <div key={num} style={{ marginBottom: '10px' }}>
                  <div style={{ fontSize: '14px', fontWeight: '700', color: '#fca5a5' }}>{num}</div>
                  <div style={{ fontSize: '11px', color: '#334155' }}>{label}</div>
                </div>
              ))}
            </div>

            {/* Staff */}
            <div>
              <h4 style={{ margin: '0 0 16px', fontSize: '11px', fontWeight: '700', color: '#334155', textTransform: 'uppercase', letterSpacing: '1.5px' }}>Staff Portal</h4>
              <Link to="/login" style={{ display: 'inline-block', padding: '10px 20px', background: ACCENT, color: '#fff', borderRadius: '8px', fontSize: '13px', fontWeight: '700', marginBottom: '10px' }}>
                Staff Login →
              </Link>
              <p style={{ margin: 0, fontSize: '11px', color: '#334155', lineHeight: '1.5', maxWidth: '160px' }}>
                For authorised medical staff and operators only.
              </p>
            </div>
          </div>

          {/* Bottom bar */}
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <span style={{ fontSize: '12px', color: '#334155' }}>
              © 2026 MediTriage. Final Year Graduate Design Project. All rights reserved.
            </span>
            <div style={{ display: 'flex', gap: '20px' }}>
              {['Privacy Policy', 'Terms of Use'].map(l => (
                <a key={l} href="#" style={{ fontSize: '12px', color: '#334155', transition: 'color 0.2s' }}
                  onMouseEnter={e => e.target.style.color = '#64748b'}
                  onMouseLeave={e => e.target.style.color = '#334155'}>{l}</a>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </>
  )
}
