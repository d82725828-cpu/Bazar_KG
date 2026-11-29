/**
 * Добавляет товары категории fast-food в Firestore.
 */
import { addProductsIfMissing, connectToFirebase } from './firebaseSeed.js'

const fastFoodProducts = [
  {
    title: 'Кола 0.5 л',
    description: 'Охлаждённый газированный напиток со вкусом колы, бутылка 0.5 л.',
    category: 'fast-food',
    brand: 'Coca-Cola',
    price: 1.5,
    rating: 0,
    thumbnail: 'https://images.unsplash.com/photo-1554866585-cd94860890b7?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Картофельные чипсы',
    description: 'Хрустящие тонкие картофельные чипсы для перекуса.',
    category: 'fast-food',
    brand: 'BazarKG',
    price: 2.5,
    rating: 0,
    thumbnail: 'https://images.unsplash.com/photo-1566478989037-eec170784d0b?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Куриные наггетсы, 6 шт.',
    description: 'Куриные наггетсы в хрустящей панировке, порция 6 штук.',
    category: 'fast-food',
    brand: 'BazarKG',
    price: 4.5,
    rating: 0,
    thumbnail: 'https://images.unsplash.com/photo-1562967914-608f82629710?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Картофель фри',
    description: 'Золотистый картофель фри, приготовленный до хрустящей корочки.',
    category: 'fast-food',
    brand: 'BazarKG',
    price: 3,
    rating: 0,
    thumbnail: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=900&q=80',
  },
  {
    title: 'Бургер классический',
    description: 'Бургер с говяжьей котлетой, булочкой и свежими овощами.',
    category: 'fast-food',
    brand: 'BazarKG',
    price: 6,
    rating: 0,
    thumbnail: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=80',
  },
]

async function main() {
  const db = await connectToFirebase()
  const result = await addProductsIfMissing(db, fastFoodProducts)
  console.log(JSON.stringify({ category: 'fast-food', created: result.created, total: result.total }))
}

main().catch((error) => {
  console.error(error.message)
  process.exitCode = 1
})