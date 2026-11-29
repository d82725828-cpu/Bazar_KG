/**
 * Синхронизирует категории товаров коллекции Firestore.
 */
import { connectToFirebase, syncCategories } from './firebaseSeed.js'

async function main() {
  const db = await connectToFirebase()
  const products = await db.collection('products').get()
  await syncCategories(db, products.docs.map((product) => product.data().category))
  const categories = await db.collection('categories').get()
  console.log(JSON.stringify({ synced: categories.size }))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})
