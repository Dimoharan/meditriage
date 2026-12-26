import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { getDatabase } from 'firebase/database'

const settings = import.meta.env.VITE_FIREBASE_CONFIG
if (!settings) {
  throw new Error('Missing Firebase web configuration. See README.md for local setup.')
}

export const firebaseConfig = JSON.parse(settings)

const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
export const rtdb = getDatabase(app)

export default app
