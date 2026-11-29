/**
 * Предоставляет React-хук для загрузки и работы с каталогом товаров.
 */
import { useEffect, useState } from 'react'
import { fetchProducts } from '../services/api.js'

export default function useCatalog() {
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    fetchProducts()
      .then((items) => { if (active) setProducts(items) })
      .catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  return { products, loading, error }
}