/**
 * Serverless-функция переводит названия товаров через Google Translate API.
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'

const LANGUAGES = new Set(['ru', 'ky', 'en'])
const MAX_PRODUCTS = 20
const MAX_TITLE_LENGTH = 500

function getAdminAuth() {
  const serviceAccountJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON
  if (!serviceAccountJson) throw new Error('Firebase Admin credentials are not configured.')

  const app = getApps().find((item) => item.name === '[DEFAULT]') || initializeApp({
    credential: cert(JSON.parse(serviceAccountJson)),
    projectId: process.env.VITE_FIREBASE_PROJECT_ID,
  })
  return getAuth(app)
}

function decodeTranslatedText(text) {
  return text.replace(/&amp;|&lt;|&gt;|&quot;|&#39;|&#x([0-9a-f]+);|&#([0-9]+);/gi, (entity, hex, decimal) => {
    if (hex) return String.fromCodePoint(parseInt(hex, 16))
    if (decimal) return String.fromCodePoint(Number(decimal))
    return { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" }[entity.toLowerCase()]
  })
}

async function translateBatch(apiKey, titles, target) {
  const url = new URL('https://translation.googleapis.com/language/translate/v2')
  url.searchParams.set('key', apiKey)
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: titles, target, format: 'text' }),
  })
  const result = await response.json()
  if (!response.ok || !Array.isArray(result.data?.translations)) {
    console.error('Google Translate API request failed:', result.error?.message || response.status)
    throw new Error('Сервис перевода не смог обработать запрос.')
  }
  return result.data.translations.map((item) => decodeTranslatedText(item.translatedText))
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const apiKey = process.env.GOOGLE_TRANSLATE_API_KEY
  if (!apiKey) {
    return res.status(500).json({ error: 'Не настроен ключ Google Cloud Translation API.' })
  }

  const authorization = req.headers.authorization || ''
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (!token) return res.status(401).json({ error: 'Требуется вход администратора.' })

  let firebaseAuth
  try {
    firebaseAuth = getAdminAuth()
  } catch (error) {
    console.error('Firebase Admin is not configured for product translations:', error.message)
    return res.status(500).json({ error: 'Не настроена проверка администратора для перевода.' })
  }

  let claims
  try {
    claims = await firebaseAuth.verifyIdToken(token)
  } catch (error) {
    console.error('Could not verify translation request:', error.message)
    return res.status(401).json({ error: 'Не удалось проверить вход администратора.' })
  }
  if (claims.admin !== true) {
    return res.status(403).json({ error: 'Перевод доступен только администратору.' })
  }

  const products = req.body?.products
  if (!Array.isArray(products) || products.length < 1 || products.length > MAX_PRODUCTS) {
    return res.status(400).json({ error: `За один запрос можно перевести от 1 до ${MAX_PRODUCTS} товаров.` })
  }

  const translations = products.map((product) => {
    if (!product || typeof product !== 'object') return null
    const title = typeof product.title === 'string' ? product.title.trim() : ''
    const languages = Array.isArray(product.languages) ? [...new Set(product.languages)] : []
    if (!title || title.length > MAX_TITLE_LENGTH || !languages.length || languages.some((language) => !LANGUAGES.has(language))) {
      return null
    }
    return {
      ...(product.id !== undefined ? { id: String(product.id) } : {}),
      title,
      languages,
      values: {},
    }
  })
  if (translations.some((product) => !product)) {
    return res.status(400).json({ error: 'Каждому товару нужны название и поддерживаемые языки перевода.' })
  }

  try {
    for (const language of LANGUAGES) {
      const requested = translations.filter((product) => product.languages.includes(language))
      if (!requested.length) continue
      const results = await translateBatch(apiKey, requested.map((product) => product.title), language)
      if (results.length !== requested.length || results.some((title) => !title.trim())) {
        throw new Error('Сервис перевода вернул неполные данные.')
      }
      requested.forEach((product, index) => {
        product.values[`title_${language}`] = results[index]
      })
    }

    return res.status(200).json({
      translations: translations.map(({ id, values }) => ({ ...(id !== undefined ? { id } : {}), ...values })),
    })
  } catch (error) {
    console.error('Failed to translate product titles:', error.message)
    return res.status(502).json({ error: error.message || 'Ошибка сервиса перевода.' })
  }
}
