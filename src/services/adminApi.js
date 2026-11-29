/**
 * Admin authentication via Firebase Auth.
 * The allowed admin email is configured in .env; Firebase Auth custom claims grant the role.
 */

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  getIdTokenResult,
} from 'firebase/auth'
import { auth } from '../firebase.js'

const ADMIN_EMAIL = import.meta.env.VITE_ADMIN_EMAIL
const SESSION_KEY = 'bazarkg-admin-session'

export async function loginAdmin(email, password) {
  if (!ADMIN_EMAIL) throw new Error('Admin credentials are not configured.')

  if (email.trim().toLowerCase() !== ADMIN_EMAIL.trim().toLowerCase()) {
    throw new Error('Неверный email или пароль.')
  }

  const credential = await signInWithEmailAndPassword(auth, email.trim().toLowerCase(), password)
  const token = await getIdTokenResult(credential.user, true)
  if (token.claims.admin !== true) {
    await signOut(auth)
    throw new Error('Для этого аккаунта не назначена роль администратора.')
  }
  // Store a flag so AdminGuard can check synchronously on first render
  sessionStorage.setItem(SESSION_KEY, '1')
}

export async function checkAdminSession() {
  const user = auth.currentUser || await new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      unsub()
      resolve(currentUser)
    })
  })
  if (!user || !ADMIN_EMAIL || user.email?.toLowerCase() !== ADMIN_EMAIL.trim().toLowerCase()) return false
  const token = await getIdTokenResult(user, true)
  return token.claims.admin === true
}

export async function logoutAdmin() {
  sessionStorage.removeItem(SESSION_KEY)
  await signOut(auth)
}

// Re-export product CRUD so AdminDashboard keeps the same import path
export {
  createAdminProduct,
  translateAdminProductTitles,
  updateAdminProduct,
  updateAdminProductTranslations,
  deleteAdminProduct,
} from './api.js'
