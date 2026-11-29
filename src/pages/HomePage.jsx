/**
 * Отображает главную страницу магазина.
 */
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { ArrowUpRight, ShoppingCart } from 'lucide-react'
import { fetchCategories, fetchProducts } from '../services/api'
import { CategoryStrip, HeroBanner, SectionHeading } from '../components/layout/Storefront.jsx'
import ProductCard from '../components/products/ProductCard.jsx'
import { readCart, saveCart } from '../features/cart/storage.js'
import { readFavorites, saveFavorites } from '../features/favorites/storage.js'
import translations from '../i18n/translations.js'
import { showPurchaseMessage } from '../utils/notifications.js'
import '../styles/storefront.css'

export default function HomePage({ onNavigate = () => {} }) {
  const { query, language } = useOutletContext()
  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [category, setCategory] = useState('all')
  const [cart, setCart] = useState(readCart)
  const [favorites, setFavorites] = useState(readFavorites)
  const t = translations[language]

  async function loadCatalog(showLoading = false) {
    if (showLoading) setLoading(true)
    setError(false)
    try {
      const [productData, categoryData] = await Promise.all([fetchProducts(), fetchCategories()])
      setProducts(productData)
      setCategories(categoryData)
    } catch {
      setError(true)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    Promise.all([fetchProducts(), fetchCategories()])
      .then(([productData, categoryData]) => {
        if (!active) return
        setProducts(productData)
        setCategories(categoryData)
      })
      .catch(() => { if (active) setError(true) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    saveCart(cart)
    window.dispatchEvent(new Event('bazarkg-store-update'))
  }, [cart])
  useEffect(() => {
    saveFavorites(favorites)
    window.dispatchEvent(new Event('bazarkg-store-update'))
  }, [favorites])
  const filteredProducts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    return products.filter((product) => (!term || product.title.toLocaleLowerCase().includes(term)) && (category === 'all' || product.category === category))
  }, [products, query, category])
  const popularProducts = useMemo(() => [...filteredProducts].sort((a, b) => b.rating - a.rating).slice(0, 4), [filteredProducts])
  const productsLabel = language === 'ru'
    ? `${filteredProducts.length} ${filteredProducts.length % 10 === 1 && filteredProducts.length % 100 !== 11 ? 'товар' : filteredProducts.length % 10 >= 2 && filteredProducts.length % 10 <= 4 && (filteredProducts.length % 100 < 12 || filteredProducts.length % 100 > 14) ? 'товара' : 'товаров'}`
    : `${filteredProducts.length} ${t.products}`

  function addToCart(product) {
    setCart((current) => {
      const found = current.find((item) => item.id === product.key)
      return found ? current.map((item) => item.id === product.key ? { ...item, quantity: item.quantity + 1 } : item) : [...current, { id: product.key, quantity: 1 }]
    })
    showPurchaseMessage()
  }

  function toggleFavorite(product) {
    setFavorites((current) => current.includes(product.key) || current.includes(product.id)
      ? current.filter((id) => id !== product.key && id !== product.id)
      : [...current, product.key])
  }

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0)

  return (
    <>
      <main className="home-page-content">
        <div className="page-shell">
          <HeroBanner
            t={t}
            onBrowse={() => onNavigate('catalog')}
            onOpenDetails={() => onNavigate('product', products[0]?.key)}
          />
          <section className="category-section" aria-label={t.categories}>
            <SectionHeading eyebrow="01 / BAZAR" title={t.categories} />
            <CategoryStrip categories={categories} active={category} onSelect={setCategory} t={t} language={language} />
          </section>
          <section className="catalog-section" id="catalog" aria-label={t.popular}>
            <div className="catalog-heading">
              <SectionHeading eyebrow="02 / ВЫБОР РЕДАКЦИИ" title={query || category !== 'all' ? t.all : t.popular} />
              <button className="text-link catalog-view-link" onClick={() => onNavigate('catalog')}>{t.viewAll}<ArrowUpRight size={15} /></button>
            </div>
            {loading && <div className="product-grid" aria-label="Loading products">{Array.from({ length: 4 }, (_, index) => <div className="product-skeleton" key={index} />)}</div>}
            {error && <div className="catalog-message"><p>{t.error}</p><button className="button button-primary" onClick={() => loadCatalog(true)}>{t.retry}</button></div>}
            {!loading && !error && popularProducts.length === 0 && <div className="catalog-message"><p>{t.empty}</p></div>}
            {!loading && !error && popularProducts.length > 0 && <div className="product-grid">{popularProducts.map((product, index) => <ProductCard key={product.key} product={product} index={index} t={t} language={language} isFavorite={favorites.includes(product.key) || favorites.includes(product.id)} onFavorite={() => toggleFavorite(product)} onAdd={() => addToCart(product)} />)}</div>}
          </section>
          <div className="catalog-note"><span className="status-dot" /><span>{t.source}</span>{!loading && !error && <span className="note-count">{productsLabel}</span>}</div>
        </div>
      </main>
      <button className="floating-cart" onClick={() => onNavigate('cart')} aria-label={`${t.cart}: ${cartCount}`}><ShoppingCart size={19} />{cartCount > 0 && <span>{cartCount}</span>}</button>
    </>
  )
}