/**
 * Seed Firestore `products` collection from DummyJSON API.
 * Run: node scripts/seedFirestore.js
 */

import { readFileSync } from 'fs'
import { createRequire } from 'module'
import https from 'https'
import path from 'path'
import { fileURLToPath } from 'url'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

// ── Load .env ────────────────────────────────────────────────────────────────
function loadEnv() {
  const envPath = path.join(__dirname, '..', '.env')
  const env = {}
  for (const line of readFileSync(envPath, 'utf8').split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq < 1) continue
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim().replace(/^["']|["']$/g, '')
  }
  return env
}

// ── HTTP GET ─────────────────────────────────────────────────────────────────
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

  // ── Init Admin SDK ────────────────────────────────────────────────────────
  const admin = require('firebase-admin')
  const serviceAccount = JSON.parse(readFileSync(saPath, 'utf8'))
  if (!admin.apps.length) {
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) })
  }
  const db = admin.firestore()

  // ── Check existing ────────────────────────────────────────────────────────
  console.log('🔍 Checking existing products in Firestore...')
  const existing = await db.collection('products').limit(1).get()
  const count = existing.docs.length

  if (count > 0) {
    console.log('✅ Products already exist in Firestore. Nothing to seed.')
    console.log('   Delete the products collection in Firebase Console to re-seed.\n')
    process.exit(0)
  }

  // ── Fetch from DummyJSON ──────────────────────────────────────────────────
  console.log('📦 Fetching products from DummyJSON...')
  const data = await httpsGet('https://dummyjson.com/products?limit=194&select=title,description,category,price,rating,thumbnail,brand')
  const products = Array.isArray(data.products) ? data.products : []
  if (!products.length) { console.error('❌ No products returned from DummyJSON'); process.exit(1) }
  console.log(`   Got ${products.length} products.\n`)

  // ── Write in batches ──────────────────────────────────────────────────────
  const BATCH_SIZE = 400
  let done = 0

  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = db.batch()
    const chunk = products.slice(i, i + BATCH_SIZE)
    for (const p of chunk) {
      const ref = db.collection('products').doc()
      const id = ref.id
      batch.set(ref, {
        id,
        key: `${id}-${slugify(p.title)}`,
        title:       p.title || '',
        description: p.description || '',
        category:    p.category || 'other',
        brand:       p.brand || '',
        price:       Number(p.price) || 0,
        rating:      Number(p.rating) || 0,
        thumbnail:   p.thumbnail || '',
        createdAt:   admin.firestore.FieldValue.serverTimestamp(),
      })
      done++
    }
    await batch.commit()
    process.stdout.write(`\r✅ Seeded: ${done} / ${products.length}   `)
  }

  console.log(`\n\n🎉 Done! ${done} products added to Firestore.\n`)
}

main().catch((err) => {
  console.error('\n❌', err.stack || err.message)
  process.exitCode = 1
})
