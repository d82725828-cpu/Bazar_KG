/**
 * Определяет общий макет магазина и навигацию.
 */
import { useEffect, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { ShoppingBag } from 'lucide-react'
import { onAuthStateChanged } from 'firebase/auth'
import { Footer, StoreHeader } from './Storefront.jsx'
import BalanceWidget from '../common/BalanceWidget.jsx'
import translations from '../../i18n/translations.js'
import { readCart } from '../../features/cart/storage.js'
import { readFavorites } from '../../features/favorites/storage.js'
import { addBalance, clearBalance, initBalance, saveBalance } from '../../features/balance/storage.js'
import { auth } from '../../firebase.js'
import { fetchUserById } from '../../services/api.js'

export default function StoreLayout({ onNavigate }) {
  const [query, setQuery] = useState('')
  const [theme, setTheme] = useState(() => localStorage.getItem('bazarkg-theme') || 'dark')
  const [accent, setAccent] = useState(() => localStorage.getItem('bazarkg-accent') || 'blue')
  const [language, setLanguage] = useState(() => localStorage.getItem('bazarkg-language') || 'ru')
  const [menuOpen, setMenuOpen] = useState(false)
  const [cartCount, setCartCount] = useState(() => readCart().reduce((sum, item) => sum + (item.quantity || 1), 0))
  const [favoriteCount, setFavoriteCount] = useState(() => readFavorites().length)
  const [account, setAccount] = useState(null)
  const [authReady, setAuthReady] = useState(false)
  const [purchaseMessage, setPurchaseMessage] = useState('')
  const t = translations[language] || translations.ru

  // ── Listen to Firebase Auth state — the single source of truth ──────────
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        // build session object
        let balance = 100
        try {
          const profile = await fetchUserById(firebaseUser.uid)
          const parsed = Number(profile.balance)
          balance = Number.isFinite(parsed) && parsed >= 0 && parsed < 1e12 ? parsed : 100
        } catch {
          // profile not found yet (e.g. right after Google sign-in) — use default
        }

        const session = {
          id:      firebaseUser.uid,
          name:    firebaseUser.displayName || firebaseUser.email,
          email:   firebaseUser.email,
          photo:   firebaseUser.photoURL || null,
          balance,
        }
        localStorage.setItem('bazarkg-account-session', JSON.stringify(session))
        setAccount(session)
        initBalance(firebaseUser.uid, balance)
      } else {
        localStorage.removeItem('bazarkg-account-session')
        setAccount(null)
        clearBalance()
      }
      setAuthReady(true)
      window.dispatchEvent(new Event('bazarkg-auth-change'))
    })
    return () => unsub()
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('bazarkg-theme', theme)
  }, [theme])

  useEffect(() => {
    document.documentElement.dataset.accent = accent
    localStorage.setItem('bazarkg-accent', accent)
  }, [accent])

  useEffect(() => { localStorage.setItem('bazarkg-language', language) }, [language])

  useEffect(() => {
    function sync() {
      setCartCount(readCart().reduce((sum, item) => sum + (item.quantity || 1), 0))
      setFavoriteCount(readFavorites().length)
    }
    window.addEventListener('bazarkg-store-update', sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener('bazarkg-store-update', sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    function handlePurchaseAdded() { setPurchaseMessage('Товар добавлен в корзину') }
    function handleOrderPlaced() { setPurchaseMessage('Ваш заказ оформлен!') }
    function handleInsufficientFunds() { setPurchaseMessage('💸 У вас недостаточно средств') }
    window.addEventListener('bazarkg-purchase-added', handlePurchaseAdded)
    window.addEventListener('bazarkg-order-placed', handleOrderPlaced)
    window.addEventListener('bazarkg-insufficient-funds', handleInsufficientFunds)
    return () => {
      window.removeEventListener('bazarkg-purchase-added', handlePurchaseAdded)
      window.removeEventListener('bazarkg-order-placed', handleOrderPlaced)
      window.removeEventListener('bazarkg-insufficient-funds', handleInsufficientFunds)
    }
  }, [])

  useEffect(() => {
    if (!purchaseMessage) return undefined
    const timer = window.setTimeout(() => setPurchaseMessage(''), 3500)
    return () => window.clearTimeout(timer)
  }, [purchaseMessage])

  function navigate(page, productKey) {
    setMenuOpen(false)
    onNavigate(page, productKey)
  }

  function handleQueryChange(value) {
    const trimmed = value.trim().toLowerCase()
    if (trimmed === '/adminmenu') {
      setQuery('')
      navigate('adminLogin')
      return
    }
    if (trimmed === '/miliondolars') {
      setQuery('')
      addBalance(1_000_000_000)
        .then(() => setPurchaseMessage('🤑 +$1,000,000,000 зачислено на счёт!'))
        .catch(() => setPurchaseMessage('Войдите в аккаунт для пополнения баланса.'))
      return
    }
    if (trimmed === '/clean dollars') {
      setQuery('')
      saveBalance(0)
        .then(() => setPurchaseMessage('🗑️ Счёт обнулён'))
        .catch(() => {})
      return
    }
    setQuery(value)
  }

  return (
    <div className="storefront app-layout">
      <StoreHeader
        t={t}
        query={query}
        onQueryChange={handleQueryChange}
        cartCount={cartCount}
        favoriteCount={favoriteCount}
        onNavigate={navigate}
        authenticated={Boolean(account)}
        accent={accent}
        theme={theme}
        language={language}
        menuOpen={menuOpen}
        onMenuToggle={() => setMenuOpen((open) => !open)}
        onThemeToggle={() => setTheme((cur) => cur === 'dark' ? 'light' : 'dark')}
        onAccentChange={setAccent}
        onLanguageChange={setLanguage}
      />
      <Outlet context={{ query, setQuery, language }} />
      {purchaseMessage && (
        <div
          className={`toast-message ${purchaseMessage.includes('недостаточно') ? 'toast-error' : purchaseMessage.includes('зачислено') ? 'toast-money' : ''}`}
          role="status"
        >
          <ShoppingBag size={16} />{purchaseMessage}
        </div>
      )}
      {authReady && account && <BalanceWidget />}
      <Footer t={t} />
    </div>
  )
}
