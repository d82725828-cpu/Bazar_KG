/**
 * Содержит вспомогательные функции обработки каталога.
 */
const categoryNames = { beauty: 'Красота', fragrances: 'Парфюмерия', furniture: 'Мебель', groceries: 'Продукты', 'fast-food': 'Фастфуд', 'home-decoration': 'Для дома', 'kitchen-accessories': 'Кухня', laptops: 'Ноутбуки', 'mens-shirts': 'Мужская одежда', 'mens-shoes': 'Мужская обувь', 'mens-watches': 'Часы', 'mobile-accessories': 'Аксессуары', motorcycle: 'Мото', 'skin-care': 'Уход', smartphones: 'Смартфоны', 'sports-accessories': 'Спорт', sunglasses: 'Очки', tablets: 'Планшеты', tops: 'Одежда', vehicle: 'Авто', 'womens-bags': 'Сумки', 'womens-dresses': 'Платья', 'womens-jewellery': 'Украшения', 'womens-shoes': 'Женская обувь', 'womens-watches': 'Женские часы' }
const categoryNamesKy = { beauty: 'Сулуулук', fragrances: 'Жыпар жыттар', furniture: 'Эмерек', groceries: 'Азык-түлүк', 'fast-food': 'Фастфуд', 'home-decoration': 'Үй жасалгасы', 'kitchen-accessories': 'Ашкана', laptops: 'Ноутбуктар', 'mens-shirts': 'Эркектер кийими', 'mens-shoes': 'Эркектер бут кийими', 'mens-watches': 'Сааттар', 'mobile-accessories': 'Аксессуарлар', motorcycle: 'Мото', 'skin-care': 'Тери кам көрүү', smartphones: 'Смартфондор', 'sports-accessories': 'Спорт', sunglasses: 'Көз айнек', tablets: 'Планшеттер', tops: 'Кийим', vehicle: 'Унаа', 'womens-bags': 'Сумкалар', 'womens-dresses': 'Көйнөктөр', 'womens-jewellery': 'Зер буюмдар', 'womens-shoes': 'Аялдар бут кийими', 'womens-watches': 'Аялдар сааты' }

export function prettyCategory(slug, language = 'ru') {
  if (language === 'ky') return categoryNamesKy[slug] || slug
  const fallback = slug.split('-').map((word) => word[0]?.toUpperCase() + word.slice(1)).join(' ')
  return language === 'en' ? fallback : categoryNames[slug] || fallback
}

export function formatPrice(value, maximumFractionDigits = 0) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits }).format(value)
}

/**
 * Возвращает локализованное название товара.
 * Порядок приоритета: title_{lang} → title_ru → title → ''
 */
export function getLocalTitle(product, language = 'ru') {
  if (!product) return ''
  return product[`title_${language}`] || product.title_ru || product.title || ''
}

/**
 * Возвращает локализованное описание товара.
 * Порядок приоритета: description_{lang} → description_ru → description → ''
 */
export function getLocalDesc(product, language = 'ru') {
  if (!product) return ''
  return product[`description_${language}`] || product.description_ru || product.description || ''
}