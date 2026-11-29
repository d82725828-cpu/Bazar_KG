/**
 * Отображает страницу каталога товаров.
 */
import { useEffect, useMemo, useState } from 'react'
import { ArrowUpDown, RotateCcw, SlidersHorizontal } from 'lucide-react'
import { useOutletContext } from 'react-router-dom'
import ProductCard from '../components/products/ProductCard.jsx'
import { readCart, saveCart } from '../features/cart/storage.js'
import { readFavorites, saveFavorites } from '../features/favorites/storage.js'
import useCatalog from '../hooks/useCatalog.js'
import translations from '../i18n/translations.js'
import { prettyCategory } from '../utils/catalog.js'
import { showPurchaseMessage } from '../utils/notifications.js'
import '../styles/storefront.css'

const colorNames = {
  black: 'Чёрный', white: 'Белый', red: 'Красный', blue: 'Синий', green: 'Зелёный',
  pink: 'Розовый', yellow: 'Жёлтый', purple: 'Фиолетовый', orange: 'Оранжевый',
  brown: 'Коричневый', gray: 'Серый', grey: 'Серый', silver: 'Серебристый', gold: 'Золотой',
}

function productColors(product) {
  const provided = Array.isArray(product.colors) ? product.colors : [product.color]
  const explicit = provided.filter(Boolean).map((color) => String(color).toLowerCase())
  const text = `${product.title} ${product.description}`.toLowerCase()
  const mentioned = Object.keys(colorNames).filter((color) => new RegExp(`\\b${color}\\b`, 'i').test(text))
  return [...new Set([...explicit, ...mentioned])]
}

export default function CatalogPage() {
  const { products, loading, error } = useCatalog()
  const { query, setQuery, language } = useOutletContext()
  const t = translations[language] || translations.ru
  const [category, setCategory] = useState('all')
  const [brand, setBrand] = useState('all')
  const [color, setColor] = useState('all')
  const [rating, setRating] = useState('all')
  const [minimumPrice, setMinimumPrice] = useState('')
  const [maximumPrice, setMaximumPrice] = useState('')
  const [sort, setSort] = useState('popular')
  const [favorites, setFavorites] = useState(readFavorites)
  const [cart, setCart] = useState(readCart)

  useEffect(() => {
    saveCart(cart)
    window.dispatchEvent(new Event('bazarkg-store-update'))
  }, [cart])
  useEffect(() => {
    saveFavorites(favorites)
    window.dispatchEvent(new Event('bazarkg-store-update'))
  }, [favorites])

  const categories = useMemo(() => [...new Set(products.map((product) => product.category).filter(Boolean))].sort(), [products])
  const brands = useMemo(() => [...new Set(products.map((product) => product.brand).filter(Boolean))].sort(), [products])
  const colors = useMemo(() => [...new Set(products.flatMap(productColors))].sort(), [products])
  const priceBounds = useMemo(() => ({
    minimum: products.length ? Math.floor(Math.min(...products.map((product) => product.price))) : 0,
    maximum: products.length ? Math.ceil(Math.max(...products.map((product) => product.price))) : 0,
  }), [products])

  const visibleProducts = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    const filtered = products.filter((product) => {
      const matchesQuery = !term || `${product.title} ${product.description} ${product.brand || ''}`.toLocaleLowerCase().includes(term)
      const matchesCategory = category === 'all' || product.category === category
      const matchesBrand = brand === 'all' || product.brand === brand
      const matchesColor = color === 'all' || productColors(product).includes(color)
      const matchesRating = rating === 'all' || Number(product.rating) >= Number(rating)
      const matchesMinimum = minimumPrice === '' || Number(product.price) >= Number(minimumPrice)
      const matchesMaximum = maximumPrice === '' || Number(product.price) <= Number(maximumPrice)
      return matchesQuery && matchesCategory && matchesBrand && matchesColor && matchesRating && matchesMinimum && matchesMaximum
    })

    return filtered.sort((left, right) => {
      if (sort === 'price-asc') return left.price - right.price
      if (sort === 'price-desc') return right.price - left.price
      if (sort === 'rating') return right.rating - left.rating
      if (sort === 'title') return left.title.localeCompare(right.title)
      return 0
    })
  }, [products, query, category, brand, color, rating, minimumPrice, maximumPrice, sort])

  function resetFilters() {
    setQuery('')
    setCategory('all')
    setBrand('all')
    setColor('all')
    setRating('all')
    setMinimumPrice('')
    setMaximumPrice('')
    setSort('popular')
  }

  function toggleFavorite(product) {
    setFavorites((current) => current.includes(product.key)
      ? current.filter((id) => id !== product.key)
      : [...current, product.key])
  }

  function addToCart(product) {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.key)
      return existing
        ? current.map((item) => item.id === product.key ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, { id: product.key, quantity: 1 }]
    })
    showPurchaseMessage()
  }

  return (
    <main className="page-shell catalog-page">
      <section className="catalog-page-heading">
        <div>
          <span className="eyebrow">BAZARKG / {t.catalog.toUpperCase()}</span>
          <h1>{t.catalogPageTitle}</h1>
          <p>{t.catalogPageDesc}</p>
        </div>
        <button className="button button-secondary reset-filters" onClick={resetFilters}><RotateCcw size={14} />{t.filterReset}</button>
      </section>

      <div className="catalog-workspace">
        <aside className="catalog-filters" aria-label={t.filterTitle}>
          <div className="filter-title"><SlidersHorizontal size={15} /><h2>{t.filterTitle}</h2></div>
          <label className="filter-field">{t.filterCategory}
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="all">{t.filterAllCategories}</option>
              {categories.map((item) => <option value={item} key={item}>{prettyCategory(item, language)}</option>)}
            </select>
          </label>
          <label className="filter-field">{t.filterPrice}
            <span className="price-range-inputs">
              <input type="number" min={priceBounds.minimum} max={priceBounds.maximum} step="1" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} placeholder={`${t.filterFrom3.split(' ')[0]} ${priceBounds.minimum}`} aria-label="Минимальная цена" />
              <input type="number" min={priceBounds.minimum} max={priceBounds.maximum} step="1" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} placeholder={`${t.filterFrom3.split(' ')[0]} ${priceBounds.maximum}`} aria-label="Максимальная цена" />
            </span>
          </label>
          <label className="filter-field">{t.filterBrand}
            <select value={brand} onChange={(event) => setBrand(event.target.value)}>
              <option value="all">{t.filterAllBrands}</option>
              {brands.map((item) => <option value={item} key={item}>{item}</option>)}
            </select>
          </label>
          <label className="filter-field">{t.filterColor}
            <select value={color} onChange={(event) => setColor(event.target.value)} disabled={!colors.length}>
              <option value="all">{t.filterAllColors}</option>
              {colors.map((item) => <option value={item} key={item}>{colorNames[item] || item}</option>)}
            </select>
            {!colors.length && <span className="filter-hint">{t.filterColorHint}</span>}
          </label>
          <label className="filter-field">{t.filterRating}
            <select value={rating} onChange={(event) => setRating(event.target.value)}>
              <option value="all">{t.filterAllRatings}</option>
              <option value="4">{t.filterFrom4}</option>
              <option value="4.5">{t.filterFrom45}</option>
              <option value="3">{t.filterFrom3}</option>
            </select>
          </label>
        </aside>

        <section className="catalog-results" aria-label={t.catalogPageTitle}>
          <div className="catalog-toolbar">
            <label className="filter-field catalog-sort"><ArrowUpDown size={14} aria-hidden="true" />
              <select value={sort} onChange={(event) => setSort(event.target.value)} aria-label="Сортировка">
                <option value="popular">{t.sortLabel}</option>
                <option value="price-asc">{t.sortPriceAsc}</option>
                <option value="price-desc">{t.sortPriceDesc}</option>
                <option value="rating">{t.sortRating}</option>
                <option value="title">{t.sortTitle}</option>
              </select>
            </label>
            <span className="catalog-result-count">{t.catalogFound} {visibleProducts.length}</span>
          </div>
          {loading && <div className="product-grid">{Array.from({ length: 8 }, (_, index) => <div className="product-skeleton" key={index} />)}</div>}
          {error && <div className="catalog-message"><p>{t.error}</p><button className="button button-primary" onClick={() => window.location.reload()}>{t.retry}</button></div>}
          {!loading && !error && visibleProducts.length === 0 && <div className="catalog-message"><p>{t.empty}</p><button className="button button-secondary" onClick={resetFilters}>{t.filterReset}</button></div>}
          {!loading && !error && visibleProducts.length > 0 && (
            <div className="product-grid">
              {visibleProducts.map((product, index) => <ProductCard key={product.key} product={product} index={index} t={t} language={language} isFavorite={favorites.includes(product.key)} onFavorite={() => toggleFavorite(product)} onAdd={() => addToCart(product)} />)}
            </div>
          )}
          <div className="catalog-note"><span className="status-dot" /><span>{t.source}</span></div>
        </section>
      </div>
    </main>
  )
}