/**
 * Хранит товары корзины в локальном хранилище.
 */
const CART_KEY = 'bazarkg-cart'

export function readCart() {
  try {
    return (JSON.parse(localStorage.getItem(CART_KEY)) ?? []).map((item) => ({ ...item, id: String(item.id) }))
  } catch {
    return []
  }
}

export function saveCart(cart) {
  localStorage.setItem(CART_KEY, JSON.stringify(cart))
}