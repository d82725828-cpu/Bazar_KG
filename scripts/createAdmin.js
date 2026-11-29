/**
 * Создаёт администратора в Firebase Authentication.
 */
import { getAuth } from 'firebase-admin/auth'
import { FieldValue } from 'firebase-admin/firestore'
import { loadEnv } from 'vite'
import { connectToFirebaseAdmin } from './firebaseSeed.js'

async function main() {
  const env = loadEnv('development', process.cwd(), '')
  const email = (env.VITE_ADMIN_EMAIL || env.ADMIN_EMAIL || '').trim().toLowerCase()
  const password = env.ADMIN_PASSWORD || env.FIREBASE_ADMIN_PASSWORD
  const missing = []

  if (!email) missing.push('VITE_ADMIN_EMAIL (or ADMIN_EMAIL)')
  if (!password) missing.push('ADMIN_PASSWORD (or FIREBASE_ADMIN_PASSWORD)')
  if (missing.length) throw new Error(`Missing admin environment variables: ${missing.join(', ')}`)

  const { app, db } = await connectToFirebaseAdmin()
  const auth = getAuth(app)
  let user
  let created = false

  try {
    user = await auth.getUserByEmail(email)
  } catch (error) {
    if (error.code !== 'auth/user-not-found') throw error
    user = await auth.createUser({ email, password })
    created = true
  }

  await auth.setCustomUserClaims(user.uid, {
    ...user.customClaims,
    admin: true,
  })

  const profileRef = db.collection('users').doc(user.uid)
  const profile = await profileRef.get()
  await profileRef.set({
    name: user.displayName || env.FIREBASE_ADMIN_NAME || 'Администратор',
    email,
    role: 'admin',
    updatedAt: FieldValue.serverTimestamp(),
    ...(!profile.exists ? { createdAt: FieldValue.serverTimestamp() } : {}),
  }, { merge: true })

  console.log(created
    ? 'Admin account created, admin role assigned, and profile saved in Firestore users. Sign in again to refresh the role.'
    : 'Admin role assigned and profile saved in Firestore users. Password was not changed; sign in again to refresh the role.')
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
