/**
 * Добавляет дополнительные товары из DummyJSON API.
 */
import { addProductsIfMissing, connectToFirebase } from './firebaseSeed.js'

const sourceUrl = 'https://dummyjson.com/products?limit=100&select=title,description,category,price,rating,thumbnail,brand'
const productsToAdd = 50

async function main() {
  const [db, sourceResponse] = await Promise.all([connectToFirebase(), fetch(sourceUrl)])
  if (!sourceResponse.ok) throw new Error(`Could not read source products: ${sourceResponse.status}`)

  const [storedSnapshot, sourceData] = await Promise.all([
    db.collection('products').get(),
    sourceResponse.json(),
  ])
  const existingTitles = new Set(storedSnapshot.docs.map((product) => product.data().title?.trim().toLowerCase()).filter(Boolean))
  const newProducts = sourceData.products
    .filter((product) => product.title && !existingTitles.has(product.title.trim().toLowerCase()))
    .slice(0, productsToAdd)

  if (newProducts.length < productsToAdd) {
    throw new Error(`Only ${newProducts.length} unique source products are available; ${productsToAdd} requested.`)
  }

  const result = await addProductsIfMissing(db, newProducts.map((product) => ({
    title: product.title,
    description: product.description,
    category: product.category,
    price: product.price,
    rating: product.rating,
    thumbnail: product.thumbnail,
    brand: product.brand || '',
  })))

  console.log(JSON.stringify({ added: result.created.length, total: result.total }))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})