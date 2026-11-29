/**
 * Отображает карточку товара с ценой, рейтингом и действиями.
 */
import { Heart, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { prettyCategory, formatPrice, getLocalTitle } from '../../utils/catalog.js'

export default function ProductCard({ product, index, t, language, isFavorite, onFavorite, onAdd }) {
  const productPath = `/product/${encodeURIComponent(product.key || product.id)}`
  const title = getLocalTitle(product, language)

  return (
    <article className="product-card" style={{ '--card-index': index }}>
      <div className="product-image-wrap">
        <Link className="product-image-link" to={productPath} aria-label={title}>
          {product.thumbnail && <img src={product.thumbnail} alt={title} loading="lazy" />}
        </Link>
        <span className="product-index">№ {String(product.id).padStart(3, '0')}</span>
        <button className={`favorite-button ${isFavorite ? 'is-favorite' : ''}`} onClick={onFavorite} aria-label={isFavorite ? t.removeFavorite : t.favorite} aria-pressed={isFavorite}>
          <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="product-info">
        <span className="product-category">{prettyCategory(product.category, language)}</span>
        <h3><Link className="product-title-link" to={productPath}>{title}</Link></h3>
        <div className="product-meta">
          <span className="product-rating">{product.rating > 0 ? <><span>★</span> {product.rating.toFixed(1)}</> : t.noRating || '—'}</span>
          <span>{product.brand || 'BazarKG'}</span>
        </div>
        <div className="product-bottom">
          <span className="product-price">{formatPrice(product.price)}</span>
          <button className="add-button" onClick={onAdd} aria-label={`${t.add}: ${title}`} title={t.add}>
            <ShoppingCart size={16} />
          </button>
        </div>
      </div>
    </article>
  )
}
