/**
 * Хранит избранные товары в локальном хранилище.
 */
const FAVORITES_KEY = 'bazarkg-favorites'

export function readFavorites() {
  try {
    return (JSON.parse(localStorage.getItem(FAVORITES_KEY)) ?? []).map(String)
  } catch {
    return []
  }
}

export function saveFavorites(favorites) {
  localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites))
}