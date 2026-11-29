/**
 * Скрипт первичного заполнения коллекции Firestore `products` товарами из DummyJSON.
 * Используется для подготовки каталога приложения при пустой базе данных.
 * Запуск: node scripts/seedFirestore.cjs
 */
'use strict'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const fs    = require('fs')
const https = require('https')
const path  = require('path')

// firebase-admin v12+ — modular imports
const { initializeApp, cert, getApps } = require('firebase-admin/app')
const { getFirestore, FieldValue }      = require('firebase-admin/firestore')

// ── Load .env ────────────────────────────────────────────────────────────────
function loadEnv() {
  const env = {}
  for (const line of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq < 1) continue
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim()
  }
  return env
}

// ── HTTPS GET ─────────────────────────────────────────────────────────────────
function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { rejectUnauthorized: false }, (res) => {
      let data = ''
      res.on('data', (c) => { data += c })
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}

function slugify(str) {
  return String(str || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

async function main() {
  const env = loadEnv()
  const saPath = env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (!saPath) { console.error('❌ FIREBASE_SERVICE_ACCOUNT_PATH not set in .env'); process.exit(1) }

  const serviceAccount = JSON.parse(fs.readFileSync(saPath, 'utf8'))
  if (!getApps().length) {
    initializeApp({ credential: cert(serviceAccount) })
  }
  const db = getFirestore()
  // Use REST transport to bypass gRPC SSL issue on corporate networks
  db.settings({ preferRest: true })

  // ── Check existing ─────────────────────────────────────────────────────────
  console.log('🔍 Checking existing products in Firestore...')
  const existing = await db.collection('products').limit(1).get()
  if (existing.size > 0) {
    console.log('✅ Products already exist. Nothing to seed.')
    console.log('   Delete the products collection in Firebase Console to re-seed.\n')
    process.exit(0)
  }

  // ── Fetch from DummyJSON ───────────────────────────────────────────────────
  console.log('📦 Fetching products from DummyJSON...')
  const data = await httpsGet('https://dummyjson.com/products?limit=194&select=title,description,category,price,rating,thumbnail,brand')
  const products = Array.isArray(data.products) ? data.products : []
  if (!products.length) { console.error('❌ No products from DummyJSON'); process.exit(1) }
  console.log(`   Got ${products.length} products.\n`)

  // ── Write in batches of 400 ────────────────────────────────────────────────
  let done = 0
  for (let i = 0; i < products.length; i += 400) {
    const batch = db.batch()
    for (const p of products.slice(i, i + 400)) {
      const ref = db.collection('products').doc()
      const id  = ref.id
      batch.set(ref, {
        id,
        key:         `${id}-${slugify(p.title)}`,
        title:       p.title       || '',
        description: p.description || '',
        category:    p.category    || 'other',
        brand:       p.brand       || '',
        price:       Number(p.price)  || 0,
        rating:      Number(p.rating) || 0,
        thumbnail:   p.thumbnail   || '',
        createdAt:   FieldValue.serverTimestamp(),
      })
      done++
    }
    await batch.commit()
    process.stdout.write(`\r✅ Seeded: ${done} / ${products.length}   `)
  }

  console.log(`\n\n🎉 Done! ${done} products written to Firestore.\n`)
}

main().catch((err) => {
  console.error('\n❌', err.stack || err.message)
  process.exitCode = 1
})
