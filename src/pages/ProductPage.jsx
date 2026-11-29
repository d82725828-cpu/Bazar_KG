/**
 * Отображает подробную страницу товара.
 */
import { useEffect, useMemo, useState } from 'react'
import { useOutletContext, useParams } from 'react-router-dom'
import { ArrowRight, Heart, ShieldCheck, ShoppingCart, Star } from 'lucide-react'
import { createProductReview, fetchProduct, fetchProductReviews } from '../services/api.js'
import { readCart, saveCart } from '../features/cart/storage.js'
import { readFavorites, saveFavorites } from '../features/favorites/storage.js'
import { formatPrice, getLocalTitle, getLocalDesc } from '../utils/catalog.js'
import translations from '../i18n/translations.js'
import { showPurchaseMessage } from '../utils/notifications.js'
import '../styles/storefront.css'

const EMPTY_REVIEWS = []

function getSessionName() {
  try {
    const session = JSON.parse(localStorage.getItem('bazarkg-account-session'))
    return session?.name || session?.email || ''
  } catch {
    return ''
  }
}

function StarPicker({ value, onChange, label }) {
  const [hovered, setHovered] = useState(0)
  const display = hovered || value
  return (
    <div className="star-picker" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star}`}
          className={`star-btn ${star <= display ? 'star-active' : ''}`}
          onMouseEnter={() => setHovered(star)}
          onMouseLeave={() => setHovered(0)}
          onClick={() => onChange(star)}
        >★</button>
      ))}
    </div>
  )
}

export default function ProductPage({ onBack }) {
  const { id } = useParams()

  // Получаем язык из контекста роутера (может отсутствовать вне Outlet)
  let language = 'ru'
  try {
    const ctx = useOutletContext() // eslint-disable-line react-hooks/rules-of-hooks
    if (ctx?.language) language = ctx.language
  } catch { /* вне Router — используем ru */ }
  const t = translations[language] || translations.ru

  const [productState, setProductState] = useState({ id: null, product: null, error: false })
  const [reviewsState, setReviewsState] = useState({ id: null, items: [], error: '' })
  const [reviewError, setReviewError] = useState('')
  const [reviewSaving, setReviewSaving] = useState(false)
  const product = productState.id === id ? productState.product : null
  const loading = productState.id !== id
  const error = productState.id === id && productState.error
  const reviews = reviewsState.id === product?.id ? reviewsState.items : EMPTY_REVIEWS
  const reviewLoadError = reviewsState.id === product?.id ? reviewsState.error : ''
  const [cart, setCart] = useState(readCart)
  const [favorites, setFavorites] = useState(readFavorites)
  const [form, setForm] = useState(() => ({ name: getSessionName(), text: '', rating: 5 }))

  useEffect(() => {
    let active = true
    fetchProduct(id)
      .then((item) => { if (active) setProductState({ id, product: item, error: false }) })
      .catch(() => { if (active) setProductState({ id, product: null, error: true }) })
    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (!product) return undefined
    let active = true
    fetchProductReviews(product.id, id)
      .then((items) => { if (active) setReviewsState({ id: product.id, items, error: '' }) })
      .catch(() => {
        if (active) setReviewsState({ id: product.id, items: [], error: t.reviewLoadError })
      })
    return () => { active = false }
  }, [product, id]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { saveCart(cart); window.dispatchEvent(new Event('bazarkg-store-update')) }, [cart])
  useEffect(() => { saveFavorites(favorites); window.dispatchEvent(new Event('bazarkg-store-update')) }, [favorites])

  const averageRating = useMemo(() => {
    if (!reviews.length) return null
    const total = reviews.reduce((sum, item) => sum + Number(item.rating), 0)
    return (total / reviews.length).toFixed(1)
  }, [reviews])

  const gallery = product?.images?.length ? product.images : product?.thumbnail ? [product.thumbnail] : []
  const isFav = favorites.includes(product?.key) || favorites.includes(product?.id)

  async function handleSubmit(event) {
    event.preventDefault()
    const name = form.name.trim() || 'Anonymous'
    const text = form.text.trim()
    if (!text) return

    setReviewSaving(true)
    setReviewError('')
    try {
      const savedReview = await createProductReview(product.id, { name, rating: Number(form.rating), text })
      setReviewsState((current) => ({
        id: product.id,
        items: [savedReview, ...(current.id === product.id ? current.items : reviews)],
        error: '',
      }))
      setForm({ name: form.name, text: '', rating: 5 })
    } catch {
      setReviewError(t.reviewError)
    } finally {
      setReviewSaving(false)
    }
  }

  function addToCart() {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.key)
      return existing
        ? current.map((item) => item.id === product.key ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, { id: product.key, quantity: 1 }]
    })
    showPurchaseMessage()
  }

  function toggleFavorite() {
    setFavorites((current) => current.includes(product.key) || current.includes(product.id)
      ? current.filter((fid) => fid !== product.key && fid !== product.id)
      : [...current, product.key])
  }

  if (loading) return <main className="page-shell"><div className="catalog-message">{t.productLoading}</div></main>
  if (error || !product) return (
    <main className="page-shell">
      <div className="catalog-message">
        {t.productLoadError}{' '}
        <button className="button button-primary" onClick={onBack}>{t.backToCatalog}</button>
      </div>
    </main>
  )

  const localTitle = getLocalTitle(product, language)
  const localDesc = getLocalDesc(product, language)

  return (
    <main className="page-shell detail-shell">
      <section className="detail-hero" id="overview">
        <div className="detail-gallery">
          <div className="detail-main-image">
            <img src={product.thumbnail} alt={localTitle} />
          </div>
          <div className="detail-thumb-row">
            {gallery.map((image, index) => (
              <div className={`detail-thumb ${index === 0 ? 'active' : ''}`} key={`${image}-${index}`}>
                <img src={image} alt={`${localTitle} ${index + 1}`} />
              </div>
            ))}
          </div>
        </div>

        <div className="detail-copy">
          <span className="eyebrow">{product.category}</span>
          <h1>{product.title}</h1>
          <div className="detail-rating-row">
            {Number(product.rating) > 0
              ? <span className="rating-badge"><Star size={12} fill="currentColor" /> {Number(product.rating).toFixed(1)}</span>
              : <span className="meta-text">{t.noRating}</span>}
            {product.brand && <span className="meta-text">{product.brand}</span>}
            <span className="meta-text">• {reviews.length} {t.reviews}</span>
          </div>

          <div className="detail-price-row">
            <span className="price-current">{formatPrice(product.price, 2)}</span>
          </div>

          <p className="detail-description">{product.description}</p>

          <div className="detail-actions">
            <button className="button button-primary large-button" onClick={addToCart}>
              <ShoppingCart size={15} /> {t.addToCart}
            </button>
            <button className="button button-secondary large-button" onClick={toggleFavorite} aria-pressed={isFav}>
              <Heart size={15} fill={isFav ? 'currentColor' : 'none'} />
              {isFav ? t.inFavorites : t.addToFavorites}
            </button>
          </div>

          <div className="stats-grid">
            <div className="mini-stat">
              <span>{t.catalogRating}</span>
              <strong>{Number(product.rating) > 0 ? `${Number(product.rating).toFixed(1)} / 5` : t.noRating}</strong>
            </div>
            <div className="mini-stat">
              <span>{t.buyerReviews}</span>
              <strong>{averageRating ? `${averageRating} / 5` : t.noReviewsYet}</strong>
            </div>
            <div className="mini-stat">
              <span>{t.categoryLabel}</span>
              <strong>{product.category}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="detail-sections" id="specs">
        <div className="info-card">
          <div className="section-heading compact-heading">
            <span className="eyebrow">{t.productDesc}</span>
            <h2>{product.title}</h2>
          </div>
          <p className="detail-description">{product.description}</p>
        </div>

        <div className="info-card">
          <div className="section-heading compact-heading">
            <span className="eyebrow">{t.catalogInfo}</span>
            <h2>{product.brand || 'BazarKG'}</h2>
          </div>
          <ul className="feature-list">
            <li><span>{t.categoryLabel}: {product.category}</span></li>
            <li><span>{t.priceLabel}: {formatPrice(product.price, 2)}</span></li>
            <li><span>{t.apiRating}: {Number(product.rating) > 0 ? `${Number(product.rating).toFixed(1)} / 5` : t.noData}</span></li>
          </ul>
        </div>
      </section>

      <section className="testimonials" id="reviews">
        <div className="testimonial-header">
          <div className="section-heading compact-heading">
            <span className="eyebrow">{t.reviewsEyebrow}</span>
            <h2>{t.reviewsTitle}</h2>
          </div>
          <button className="link-button">
            {t.viewAll} <ArrowRight size={14} />
          </button>
        </div>

        <div className="review-grid">
          {reviewLoadError && <p className="catalog-message" role="alert">{reviewLoadError}</p>}
          {reviews.length > 0 ? (
            reviews.map((item) => (
              <article className="review-card" key={item.id}>
                <div className="review-top">
                  <div className="avatar">{item.name.charAt(0).toUpperCase()}</div>
                  <div>
                    <strong>{item.name}</strong>
                    <span>{new Date(item.date).toLocaleDateString(language === 'en' ? 'en-US' : language === 'ky' ? 'ky-KG' : 'ru-RU')}</span>
                  </div>
                </div>
                <div className="review-stars">{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</div>
                <p>{item.text}</p>
              </article>
            ))
          ) : (
            <div className="review-card review-empty">
              <p>{t.noReviewsText}</p>
            </div>
          )}
        </div>
      </section>

      <section className="review-form-card">
        <div className="section-heading compact-heading">
          <span className="eyebrow">{t.reviewFormEyebrow}</span>
          <h2>{t.reviewFormTitle}</h2>
        </div>

        <form className="review-form" onSubmit={handleSubmit}>
          <div className="review-field-group">
            <label>
              {t.reviewYourName}
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))}
                placeholder={t.reviewNamePlaceholder}
              />
            </label>
            <label>
              {t.reviewRating}
              <StarPicker
                value={form.rating}
                onChange={(star) => setForm((c) => ({ ...c, rating: star }))}
                label={t.reviewRating}
              />
            </label>
          </div>

          <label>
            {t.reviewText}
            <textarea
              value={form.text}
              onChange={(e) => setForm((c) => ({ ...c, text: e.target.value }))}
              rows={4}
              placeholder={t.reviewTextPlaceholder}
            />
          </label>

          <button type="submit" className="button button-primary large-button" disabled={reviewSaving}>
            {reviewSaving ? t.reviewSubmitting : t.reviewSubmit}
          </button>
          {reviewError && <p className="catalog-message" role="alert">{reviewError}</p>}
        </form>
      </section>

      <section className="newsletter-banner">
        <div>
          <span className="eyebrow">{t.newsletterEyebrow}</span>
          <h3>{t.newsletterTitle}</h3>
        </div>
        <div className="newsletter-row">
          <input type="email" placeholder="Email" aria-label="Email" />
          <button className="button button-primary">{t.newsletterSubscribe}</button>
        </div>
        <div className="security-note"><ShieldCheck size={14} /> {t.newsletterNote}</div>
      </section>
    </main>
  )
}
