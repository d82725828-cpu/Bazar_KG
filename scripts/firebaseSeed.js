/**
 * Предоставляет общие функции подключения к Firebase и наполнения базы.
 */
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { cert, initializeApp } from 'firebase-admin/app'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { loadEnv } from 'vite'

export async function connectToFirebaseAdmin() {
  const env = loadEnv('development', process.cwd(), '')
  const missingKeys = []
  if (!env.VITE_FIREBASE_PROJECT_ID) missingKeys.push('VITE_FIREBASE_PROJECT_ID')
  if (!env.FIREBASE_SERVICE_ACCOUNT_PATH) missingKeys.push('FIREBASE_SERVICE_ACCOUNT_PATH')
  if (missingKeys.length) {
    throw new Error(`Missing Firebase seed environment variables: ${missingKeys.join(', ')}`)
  }

  const serviceAccountPath = path.resolve(process.cwd(), env.FIREBASE_SERVICE_ACCOUNT_PATH)
  let serviceAccount
  try {
    serviceAccount = JSON.parse(await readFile(serviceAccountPath, 'utf8'))
  } catch (error) {
    throw new Error(`Could not read Firebase service-account file at ${serviceAccountPath}: ${error.message}`)
  }

  const app = initializeApp({
    credential: cert(serviceAccount),
    projectId: env.VITE_FIREBASE_PROJECT_ID,
  })
  return { app, db: getFirestore(app) }
}

export async function connectToFirebase() {
  const { db } = await connectToFirebaseAdmin()
  return db
}

export async function addProductsIfMissing(db, products) {
  const collection = db.collection('products')
  const snapshot = await collection.get()
  const titles = new Set(snapshot.docs
    .map((product) => product.data().title?.trim().toLowerCase())
    .filter(Boolean))
  const created = []
  let batch = db.batch()
  let batchSize = 0

  await syncCategories(db, [
    ...snapshot.docs.map((product) => product.data().category),
    ...products.map((product) => product.category),
  ])

  for (const product of products) {
    const title = product.title.trim().toLowerCase()
    if (titles.has(title)) continue
    batch.set(collection.doc(), {
      ...product,
      createdAt: FieldValue.serverTimestamp(),
    })
    titles.add(title)
    created.push(product.title)
    batchSize += 1

    if (batchSize === 450) {
      await batch.commit()
      batch = db.batch()
      batchSize = 0
    }
  }

  if (batchSize) await batch.commit()
  return { created, total: snapshot.size + created.length }
}

export async function syncCategories(db, categoryNames) {
  const categories = [...new Set(categoryNames
    .map((name) => String(name || '').trim())
    .filter(Boolean))]

  for (let offset = 0; offset < categories.length; offset += 450) {
    const batch = db.batch()
    categories.slice(offset, offset + 450).forEach((name) => {
      const id = encodeURIComponent(name.toLocaleLowerCase())
      batch.set(db.collection('categories').doc(id), {
        name,
        slug: name,
        updatedAt: FieldValue.serverTimestamp(),
      }, { merge: true })
    })
    await batch.commit()
  }
}
