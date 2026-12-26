import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { signInWithEmailAndPassword } from 'firebase/auth'
import { ref, get } from 'firebase/database'
import { auth, rtdb } from '../firebase/config'

const ROLE_ROUTES = { doctor: '/doctor', operator: '/operator', admin: '/admin' }

const AUTH_ERRORS = {
  'auth/user-not-found':      'No account found with this email.',
  'auth/wrong-password':      'Incorrect password.',
  'auth/invalid-credential':  'Invalid email or password.',
  'auth/invalid-email':       'Please enter a valid email address.',
  'auth/too-many-requests':   'Too many attempts. Try again later.',
  'auth/user-disabled':       'This account has been disabled.',
}

const s = {
  page: {
    minHeight: '100vh',
    background: 'linear-gradient(135deg, #0a1628 0%, #1a3a6b 100%)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px',
  },
  card: {
    background: '#ffffff', borderRadius: '12px', padding: '48px 40px',
    width: '100%', maxWidth: '420px', boxShadow: '0 20px 60px rgba(0,0,0,0.4)',
  },
  logoArea:   { textAlign: 'center', marginBottom: '32px' },
  logoIcon:   {
    width: '56px', height: '56px',
    background: 'linear-gradient(135deg, #0a1628, #1a3a6b)',
    borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
    margin: '0 auto 16px', fontSize: '24px',
  },
  appName:  { fontSize: '28px', fontWeight: '700', color: '#0a1628', margin: '0 0 4px', letterSpacing: '-0.5px' },
  tagline:  { fontSize: '13px', color: '#6b7a99', margin: 0, textTransform: 'uppercase', letterSpacing: '1px' },
  divider:  { height: '1px', background: '#e8ecf4', margin: '24px 0' },
  label:    { display: 'block', fontSize: '12px', fontWeight: '700', color: '#0a1628', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.5px' },
  input:    { width: '100%', padding: '12px 14px', border: '1.5px solid #d0d8e8', borderRadius: '8px', fontSize: '15px', color: '#0a1628', outline: 'none', marginBottom: '16px', background: '#f8fafd', boxSizing: 'border-box' },
  button:   { width: '100%', padding: '14px', background: 'linear-gradient(135deg, #0a1628, #1a3a6b)', color: '#fff', border: 'none', borderRadius: '8px', fontSize: '15px', fontWeight: '600', cursor: 'pointer', letterSpacing: '0.5px' },
  btnBusy:  { opacity: 0.65, cursor: 'not-allowed' },
  footer:   { textAlign: 'center', marginTop: '20px', fontSize: '12px', color: '#8a95aa' },
}

export default function Login() {
  const [email,    setEmail]    = useState('')
  const [password, setPassword] = useState('')
  const [error,    setError]    = useState('')
  const [loading,  setLoading]  = useState(false)
  const navigate = useNavigate()

  async function handleLogin(e) {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const cred = await signInWithEmailAndPassword(auth, email, password)
      const uid  = cred.user.uid

      const snap = await get(ref(rtdb, `/users/${uid}/role`))
      const role = snap.val()

      if (!role) {
        setError('Account not set up. Contact administrator.')
        setLoading(false)
        return
      }

      const route = ROLE_ROUTES[role]
      if (!route) {
        setError('Access denied. Contact admin.')
        setLoading(false)
        return
      }

      navigate(route)
    } catch (err) {
      setError(AUTH_ERRORS[err.code] || 'Login failed. Please try again.')
      setLoading(false)
    }
  }

  return (
    <div style={s.page}>
      <div style={s.card}>
        <div style={s.logoArea}>
          <div style={s.logoIcon}>
            <span style={{ color: '#fff', fontWeight: 'bold', fontSize: '22px' }}>+</span>
          </div>
          <h1 style={s.appName}>MediTriage</h1>
          <p style={s.tagline}>AI-Powered Emergency Response</p>
        </div>

        <div style={s.divider}/>

        <form onSubmit={handleLogin}>
          <label style={s.label} htmlFor="email">Email Address</label>
          <input id="email" style={s.input} type="email" placeholder="demo@example.org"
            value={email} onChange={e => setEmail(e.target.value)} required disabled={loading}/>

          <label style={s.label} htmlFor="password">Password</label>
          <input id="password" style={{ ...s.input, marginBottom: error ? '12px' : '24px' }}
            type="password" placeholder="••••••••"
            value={password} onChange={e => setPassword(e.target.value)} required disabled={loading}/>

          {error && (
            <div style={{ background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: '8px', padding: '10px 14px', marginBottom: '16px', fontSize: '13px', color: '#dc2626', fontWeight: '500' }}>
              {error}
            </div>
          )}

          <button style={{ ...s.button, ...(loading ? s.btnBusy : {}) }} type="submit" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>

        <p style={s.footer}>Authorized personnel only &mdash; MediTriage v1.0</p>
      </div>
    </div>
  )
}
