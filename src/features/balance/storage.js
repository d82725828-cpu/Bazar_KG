/**
 * Balance storage — hybrid:
 *   • If a user session exists, balance is read/written to Firebase (users/{uid}.balance).
 *   • Locally we keep a cache in memory (+ broadcast via event) so UI reacts instantly.
 *   • If no session (guest), balance is 0 and operations are no-ops.
 */

import { updateUserBalance } from '../../services/api.js'

const STARTING_BALANCE = 100

// In-memory cache so we don't need localStorage at all
let _cache = null          // null = not yet loaded
let _userId = null         // current logged-in user id

/** Call this once after login/register with the user id and their initial balance */
export function initBalance(userId, balance) {
  _userId = userId
  _cache = typeof balance === 'number' && Number.isFinite(balance) ? balance : STARTING_BALANCE
  _broadcast()
}

/** Call on logout to clear the in-memory cache */
export function clearBalance() {
  _userId = null
  _cache = null
  _broadcast()
}

/** Read current balance (0 if not logged in) */
export function readBalance() {
  if (_userId === null) return 0
  return _cache ?? 0
}

/** Persist balance to Firebase and update local cache */
export async function saveBalance(amount) {
  if (!_userId) return
  await updateUserBalance(_userId, amount)
  _cache = amount
  _broadcast()
}

export async function addBalance(amount) {
  const next = readBalance() + amount
  await saveBalance(next)
  return next
}

/** Returns false (and does NOT deduct) when funds are insufficient */
export async function deductBalance(amount) {
  const current = readBalance()
  if (current < amount) return false
  await saveBalance(current - amount)
  return true
}

function _broadcast() {
  window.dispatchEvent(new Event('bazarkg-balance-change'))
}
