/**
 * src/services/api.js
 * Shared data operations use Firebase Firestore.
 *
 * Collections:
 *   products  – catalogue items and per-product reviews
 *   users     – store user profiles (email, name, balance); credentials live in Firebase Auth
 *   orders    – customer orders
 */

import {
  collection, doc, getDoc, getDocs, addDoc, setDoc, writeBatch,
  updateDoc, deleteDoc, query, orderBy, serverTimestamp, runTransaction, Timestamp,
} from 'firebase/firestore'
import { auth, db } from '../firebase.js'

// ─── helpers ──────────────────────────────────────────────────────────────────

function normalizeProduct(raw, id) {
  // Используем title_ru или title как основу для URL-слага (не объект)
  const slugSource = String(raw.title_ru || raw.title || 'product')
  const slug = slugSource.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return {
    ...raw,
    id: String(id),
    key: raw.key || `${id}-${slug}`,
    // title остаётся как запасной вариант если локализованных полей нет
    title: raw.title_ru || raw.title || '',
    description: raw.description_ru || raw.description || '',
    price: Number(raw.price) || 0,
    rating: Number(raw.rating) || 0,
    thumbnail: raw.thumbnail || raw.image || '',
    category: raw.category || 'other',
  }
}

// ─── Products cache (same pattern as before) ─────────────────────────────────

let productsRequest = null

export async function fetchProducts() {
  if (!productsRequest) {
    productsRequest = (async () => {
      const snap = await getDocs(collection(db, 'products'))
      return snap.docs.map((d) => normalizeProduct(d.data(), d.id))
    })().catch((err) => {
      productsRequest = null
      throw err
    })
  }
  return productsRequest
}

export function invalidateProductsCache() {
  productsRequest = null
}

export async function fetchProduct(id) {
  const products = await fetchProducts()
  return (
    products.find((p) => p.key === id) ||
    products.find((p) => p.id === String(id)) ||
    (() => { throw new Error('Product not found') })()
  )
}

export async function fetchCategories() {
  const snap = await getDocs(collection(db, 'categories'))
  return snap.docs
    .map((category) => category.data().slug || category.data().name)
    .filter(Boolean)
    .sort()
}

function categoryDocumentId(category) {
  return encodeURIComponent(String(category || '').trim().toLocaleLowerCase())
}

async function saveCategory(category) {
  const name = String(category || '').trim()
  if (!name) return
  await setDoc(doc(db, 'categories', categoryDocumentId(name)), {
    name,
    slug: name,
    updatedAt: serverTimestamp(),
  }, { merge: true })
}

// ─── Product reviews ─────────────────────────────────────────────────────────

async function migrateLocalProductReviews(productId, legacyKey) {
  if (typeof window === 'undefined') return

  const storageKey = 'bazarkg-product-reviews'
  const stored = localStorage.getItem(storageKey)
  if (!stored) return

  const legacyReviews = JSON.parse(stored)
  if (!legacyReviews || typeof legacyReviews !== 'object' || Array.isArray(legacyReviews)) {
    throw new Error('Legacy product reviews have an invalid format.')
  }

  const keys = [...new Set([String(legacyKey), String(productId)])]
  const matchingKeys = keys.filter((key) => Array.isArray(legacyReviews[key]) && legacyReviews[key].length)
  if (!matchingKeys.length) return

  const reviewsRef = collection(db, 'products', String(productId), 'reviews')
  for (const key of matchingKeys) {
    const reviews = legacyReviews[key]
    for (let index = 0; index < reviews.length; index += 1) {
      const review = reviews[index]
      const reviewId = encodeURIComponent(String(review.id ?? index))
      const parsedDate = review.date ? new Date(review.date) : null
      await setDoc(doc(reviewsRef, `legacy-${reviewId}`), {
        name: String(review.name || 'Anonymous'),
        rating: Number(review.rating) || 0,
        text: String(review.text || ''),
        createdAt: parsedDate && !Number.isNaN(parsedDate.getTime())
          ? Timestamp.fromDate(parsedDate)
          : serverTimestamp(),
      })
    }
    delete legacyReviews[key]
  }

  localStorage.setItem(storageKey, JSON.stringify(legacyReviews))
}

export async function fetchProductReviews(productId, legacyKey = productId) {
  await migrateLocalProductReviews(productId, legacyKey)
  const snap = await getDocs(query(
    collection(db, 'products', String(productId), 'reviews'),
    orderBy('createdAt', 'desc'),
  ))
  return snap.docs.map((review) => {
    const data = review.data()
    return {
      ...data,
      id: review.id,
      date: data.createdAt?.toDate?.()?.toISOString() ?? data.date ?? null,
    }
  })
}

export async function createProductReview(productId, review) {
  const date = new Date().toISOString()
  const ref = await addDoc(collection(db, 'products', String(productId), 'reviews'), {
    ...review,
    createdAt: serverTimestamp(),
  })
  return { id: ref.id, ...review, date }
}

// ─── Admin product CRUD ──────────────────────────────────────────────────────

export async function createAdminProduct(product) {
  const ref = await addDoc(collection(db, 'products'), {
    ...product,
    createdAt: serverTimestamp(),
  })
  await saveCategory(product.category)
  invalidateProductsCache()
  const snap = await getDoc(ref)
  return normalizeProduct(snap.data(), snap.id)
}

export async function updateAdminProduct(id, product) {
  await updateDoc(doc(db, 'products', id), { ...product, updatedAt: serverTimestamp() })
  await saveCategory(product.category)
  invalidateProductsCache()
}

export async function translateAdminProductTitles(products) {
  const user = auth.currentUser
  if (!user) throw new Error('Войдите в аккаунт администратора, чтобы перевести товары.')

  const token = await user.getIdToken()
  const response = await fetch('/api/translate-products', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ products }),
  })
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Не удалось перевести названия товаров.')
  if (!Array.isArray(result.translations) || result.translations.length !== products.length) {
    throw new Error('Сервис перевода вернул неполные данные.')
  }
  return result.translations
}

export async function updateAdminProductTranslations(translations) {
  if (!translations.length) return

  const batch = writeBatch(db)
  translations.forEach(({ id, ...fields }) => {
    batch.update(doc(db, 'products', id), {
      ...fields,
      updatedAt: serverTimestamp(),
    })
  })
  await batch.commit()
  invalidateProductsCache()
}

export async function deleteAdminProduct(id) {
  await deleteDoc(doc(db, 'products', id))
  invalidateProductsCache()
}

// ─── Users ──────────────────────────────────────────────────────────────────

export async function fetchUsers() {
  const snap = await getDocs(collection(db, 'users'))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      id: d.id,
      ...data,
      createdAt: data.createdAt?.toDate?.()?.toISOString() ?? data.createdAt ?? null,
    }
  })
}

export async function fetchUserById(id) {
  const snap = await getDoc(doc(db, 'users', id))
  if (!snap.exists()) throw new Error('User not found')
  return { id: snap.id, ...snap.data() }
}

export async function createUser(user) {
  // Use setDoc with user-chosen id (Firebase Auth uid) or addDoc
  const ref = await addDoc(collection(db, 'users'), user)
  const snap = await getDoc(ref)
  return { id: snap.id, ...snap.data() }
}

export async function createUserWithId(uid, user) {
  const profile = { ...user, createdAt: serverTimestamp() }
  await setDoc(doc(db, 'users', uid), profile)
  return { id: uid, ...user }
}

export async function updateUserBalance(userId, balance) {
  await updateDoc(doc(db, 'users', userId), { balance })
}

export async function updateUserProfile(userId, { name, photoURL, bio }) {
  const fields = {}
  if (name !== undefined)     fields.name     = name
  if (photoURL !== undefined) fields.photoURL = photoURL
  if (bio !== undefined)      fields.bio      = bio
  await updateDoc(doc(db, 'users', userId), fields)
}

export function getSessionUserId() {
  try {
    const session = JSON.parse(localStorage.getItem('bazarkg-account-session'))
    return session?.id ?? null
  } catch {
    return null
  }
}

// ─── Orders ──────────────────────────────────────────────────────────────────

export async function createOrder(order) {
  const ref = doc(collection(db, 'orders'))
  let balance = null

  await runTransaction(db, async (transaction) => {
    if (order.userId && order.userId !== 'guest') {
      const userRef = doc(db, 'users', order.userId)
      const userSnap = await transaction.get(userRef)
      if (!userSnap.exists()) throw new Error('Профиль пользователя не найден.')

      const currentBalance = Number(userSnap.data().balance) || 0
      if (currentBalance < order.total) throw new Error('Недостаточно средств для оформления заказа.')
      balance = currentBalance - order.total
      transaction.update(userRef, { balance })
    }

    transaction.set(ref, {
      ...order,
      createdAt: serverTimestamp(),
    })
  })

  // Отправляем уведомление в Telegram (не блокируем — ошибка не должна ломать заказ)
  try {
    await fetch('/api/notify-telegram', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        orderId: ref.id,
        userName: order.userName,
        userId: order.userId,
        address: order.address,
        phone: order.phone,
        items: order.items,
        total: order.total,
      }),
    })
  } catch (telegramErr) {
    console.warn('Telegram notification failed (non-critical):', telegramErr)
  }

  return { id: ref.id, ...order, balance }
}

export async function fetchOrders() {
  const snap = await getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc')))
  return snap.docs.map((d) => {
    const data = d.data()
    return {
      ...data,
      id: d.id,
      // serverTimestamp → Timestamp object; convert to ISO string for the UI
      createdAt: data.createdAt?.toDate?.()?.toISOString() ?? data.createdAt ?? null,
    }
  })
}

export async function updateOrderStatus(orderId, status) {
  await updateDoc(doc(db, 'orders', orderId), { status })
}
