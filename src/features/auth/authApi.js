/**
 * Содержит функции регистрации, входа и управления аутентификацией.
 */
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
  GoogleAuthProvider,
  signInWithPopup,
} from 'firebase/auth'
import { auth } from '../../firebase.js'
import { createUserWithId, fetchUserById } from '../../services/api.js'

const STARTING_BALANCE = 100

export async function registerUser({ name, email, password }) {
  const normalizedEmail = email.trim().toLowerCase()
  const credential = await createUserWithEmailAndPassword(auth, normalizedEmail, password)
  const { user } = credential
  await updateProfile(user, { displayName: name.trim() })
  await createUserWithId(user.uid, {
    name: name.trim(),
    email: normalizedEmail,
    balance: STARTING_BALANCE,
  })
  return { id: user.uid, name: name.trim(), email: normalizedEmail, balance: STARTING_BALANCE }
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase()
  const credential = await signInWithEmailAndPassword(auth, normalizedEmail, password)
  const { user } = credential
  let balance = STARTING_BALANCE
  try {
    const profile = await fetchUserById(user.uid)
    const parsed = Number(profile.balance)
    balance = Number.isFinite(parsed) && parsed >= 0 && parsed < 1e12 ? parsed : STARTING_BALANCE
  } catch { /* profile missing — use default */ }
  return { id: user.uid, name: user.displayName || user.email, email: user.email, balance }
}

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  const credential = await signInWithPopup(auth, provider)
  const { user } = credential

  // Create Firestore profile if it doesn't exist yet
  let balance = STARTING_BALANCE
  try {
    const profile = await fetchUserById(user.uid)
    const parsed = Number(profile.balance)
    balance = Number.isFinite(parsed) && parsed >= 0 && parsed < 1e12 ? parsed : STARTING_BALANCE
  } catch {
    // New Google user — create profile
    await createUserWithId(user.uid, {
      name: user.displayName || user.email,
      email: user.email,
      balance: STARTING_BALANCE,
    })
  }

  return {
    id: user.uid,
    name: user.displayName || user.email,
    email: user.email,
    photo: user.photoURL || null,
    balance,
  }
}

export async function logoutUser() {
  await signOut(auth)
}

/** Обновить displayName в Firebase Auth (для синхронизации с Firestore) */
export async function updateUserDisplayName(name) {
  if (auth.currentUser) {
    await updateProfile(auth.currentUser, { displayName: name.trim() })
  }
}
