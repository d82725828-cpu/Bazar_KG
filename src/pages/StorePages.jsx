/**
 * Содержит страницы корзины, избранного и профиля.
 */
import { useEffect, useMemo, useState } from 'react'
import { Camera, DollarSign, Eye, EyeOff, Heart, LogOut, Pencil, ShoppingCart, Trash2, UserRound, Wallet, X } from 'lucide-react'
import { onAuthStateChanged } from 'firebase/auth'
import { useOutletContext } from 'react-router-dom'
import EmptyState from '../components/common/EmptyState.jsx'
import { readCart, saveCart } from '../features/cart/storage.js'
import { readFavorites, saveFavorites } from '../features/favorites/storage.js'
import { addBalance, clearBalance, initBalance, readBalance } from '../features/balance/storage.js'
import { loginUser, loginWithGoogle, logoutUser, registerUser, updateUserDisplayName } from '../features/auth/authApi.js'
import { auth } from '../firebase.js'
import useCatalog from '../hooks/useCatalog.js'
import { formatPrice } from '../utils/catalog.js'
import translations from '../i18n/translations.js'
import { showOrderMessage, showPurchaseMessage } from '../utils/notifications.js'
import { createOrder, updateUserProfile } from '../services/api.js'
import '../styles/storefront.css'

function readStorage(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}

/** Читает language из Outlet-контекста и возвращает объект переводов */
function useT() {
  let language = 'ru'
  try {
    // useOutletContext бросает если компонент вне Outlet — ловим
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const ctx = useOutletContext()
    if (ctx?.language) language = ctx.language
  } catch { /* вне Router — используем ru */ }
  return translations[language] || translations.ru
}

function StorePageShell({ title, eyebrow, children, authMode = false }) {
  return (
    <main className={`page-shell account-shell ${authMode ? 'auth-shell' : ''}`}>
      {!authMode && (
        <div className="account-title">
          <span className="eyebrow">{eyebrow}</span>
          <h1>{title}</h1>
        </div>
      )}
      {children}
    </main>
  )
}

/* ── Cart ─────────────────────────────────────────────────── */
export function CartPage({ onNavigate }) {
  const t = useT()
  const { products, loading, error } = useCatalog()
  const [cart, setCart] = useState(readCart)
  const [balance, setBalance] = useState(readBalance)
  const [checkoutError, setCheckoutError] = useState('')
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [showCheckoutModal, setShowCheckoutModal] = useState(false)
  const [checkoutForm, setCheckoutForm] = useState({ address: '', phone: '' })

  // Если баланс ещё не инициализирован при перезагрузке — взять из сессии
  useEffect(() => {
    const session = readStorage('bazarkg-account-session', null)
    if (session?.id) {
      const cached = readBalance()
      // initBalance уже мог быть вызван из StoreLayout (async), используем его,
      // иначе берём значение из сессии как запасной вариант
      if (cached === 0 && typeof session.balance === 'number' && session.balance > 0) {
        initBalance(session.id, session.balance)
        setBalance(session.balance)
      } else if (cached > 0) {
        setBalance(cached)
      }
    }
  }, [])
  const productById = useMemo(() => {
    const map = new Map()
    products.forEach((p) => {
      map.set(p.key, p)
      if (!map.has(p.id)) map.set(p.id, p)
    })
    return map
  }, [products])
  const rows = cart.map((item) => ({ ...item, product: productById.get(item.id) })).filter((item) => item.product)
  const total = rows.reduce((sum, item) => sum + item.product.price * item.quantity, 0)
  const count = rows.length  // количество уникальных позиций
  const canAfford = rows.length === 0 || balance >= total

  useEffect(() => {
    saveCart(cart)
    window.dispatchEvent(new Event('bazarkg-store-update'))
  }, [cart])

  useEffect(() => {
    function sync() { setBalance(readBalance()) }
    window.addEventListener('bazarkg-balance-change', sync)
    return () => window.removeEventListener('bazarkg-balance-change', sync)
  }, [])

  function updateQuantity(id, delta) {
    setCart((current) => current
      .map((item) => item.id === id ? { ...item, quantity: item.quantity + delta } : item)
      .filter((item) => item.quantity > 0))
  }

  async function handleCheckout() {
    const session = JSON.parse(localStorage.getItem('bazarkg-account-session') || 'null')

    // Используем React-состояние balance (синхронно актуальное), а не readBalance()
    // чтобы избежать race condition при загрузке страницы
    const currentBalance = balance
    if (session?.id && currentBalance < total) {
      setCheckoutError(`💸 Недостаточно средств. Баланс: ${formatPrice(currentBalance)}, нужно: ${formatPrice(total)}`)
      return
    }

    // Открываем модальное окно для ввода адреса и телефона
    setCheckoutError('')
    setShowCheckoutModal(true)
  }

  async function handleConfirmOrder() {
    const session = JSON.parse(localStorage.getItem('bazarkg-account-session') || 'null')
    const currentBalance = balance

    if (!checkoutForm.address.trim()) {
      setCheckoutError(t.checkoutNeedAddress)
      return
    }
    if (!checkoutForm.phone.trim()) {
      setCheckoutError(t.checkoutNeedPhone)
      return
    }

    setCheckoutBusy(true)
    setCheckoutError('')
    try {
      const order = await createOrder({
        userId: session?.id ?? 'guest',
        userName: session?.name || session?.email || 'Гость',
        address: checkoutForm.address.trim(),
        phone: checkoutForm.phone.trim(),
        items: rows.map(({ product, quantity }) => ({
          id: product.id,
          title: product.title,
          price: product.price,
          quantity,
          thumbnail: product.thumbnail,
        })),
        total,
        status: 'new',
      })
      // Обновляем баланс в памяти + в localStorage-сессии после списания через Firestore транзакцию
      if (session?.id) {
        const newBalance = typeof order.balance === 'number' ? order.balance : Math.max(0, currentBalance - total)
        initBalance(session.id, newBalance)
        // Обновляем сессию в localStorage чтобы после перезагрузки показывался актуальный баланс
        try {
          const updatedSession = { ...session, balance: newBalance }
          localStorage.setItem('bazarkg-account-session', JSON.stringify(updatedSession))
        } catch { /* ignore */ }
      }
      setCart([])
      setShowCheckoutModal(false)
      setCheckoutForm({ address: '', phone: '' })
      showOrderMessage()
    } catch (err) {
      setCheckoutError(err.message || t.cartCheckedOut)
    } finally {
      setCheckoutBusy(false)
    }
  }

  return (
    <StorePageShell title={t.cartTitle} eyebrow={t.cartEyebrow} onNavigate={onNavigate}>
      {loading && <div className="account-message">{t.cartLoadingProducts}</div>}
      {error && <div className="account-message">{t.cartLoadError}</div>}
      {!loading && !error && rows.length === 0 && <EmptyState icon={ShoppingCart} title={t.cartEmpty} action={t.cartGoToCatalog} onAction={() => onNavigate('home')} />}
      {!loading && !error && rows.length > 0 && (
        <div className="cart-layout">
          <section className="account-list" aria-label={t.cartTitle}>
            {rows.map(({ product, quantity }) => (
              <article className="account-product-row" key={product.key}>
                <img src={product.thumbnail} alt={product.title} />
                <div className="account-product-info">
                  <span className="eyebrow">{product.brand || product.category}</span>
                  <h2>{product.title}</h2>
                  <strong>{formatPrice(product.price)}</strong>
                </div>
                <div className="quantity-control" aria-label={`${quantity}`}>
                  <button onClick={() => updateQuantity(product.key, -1)} aria-label="−">−</button>
                  <span>{quantity}</span>
                  <button onClick={() => updateQuantity(product.key, 1)} aria-label="+">+</button>
                </div>
                <button className="icon-button remove-item" onClick={() => updateQuantity(product.key, -quantity)} aria-label={`Удалить ${product.title}`} title="Удалить">
                  <Trash2 size={17} />
                </button>
              </article>
            ))}
          </section>
          <aside className="order-summary">
            <span className="eyebrow">{t.cartToPay}</span>
            <div className="summary-line"><span>{t.cartPositions} ({count})</span><strong>{formatPrice(total)}</strong></div>
            <div className="summary-line"><span>{t.cartDelivery}</span><strong>{t.cartDeliveryFree}</strong></div>
            <div className="summary-total"><span>{t.cartToPay}</span><strong>{formatPrice(total)}</strong></div>
            <div className="summary-line"><span>{t.cartBalance}</span><strong style={{ color: balance >= total ? 'var(--mint)' : '#ff7187' }}>{formatPrice(balance)}</strong></div>
            {!canAfford && rows.length > 0 && (
              <p className="cart-balance-warn">{t.cartNotEnough}</p>
            )}
            {checkoutError && <p className="cart-balance-warn" role="alert">{checkoutError}</p>}
            <button className="button button-primary checkout-button" onClick={handleCheckout} disabled={rows.length === 0 || checkoutBusy}>
              {checkoutBusy ? t.cartCheckedOut : t.cartCheckout}
            </button>
          </aside>
        </div>
      )}

      {/* ── Модальное окно оформления заказа ── */}
      {showCheckoutModal && (
        <div className="checkout-modal-backdrop" role="dialog" aria-modal="true" aria-label={t.checkoutTitle}>
          <div className="checkout-modal">
            <div className="checkout-modal-header">
              <h2>{t.checkoutTitle}</h2>
              <button className="icon-button" onClick={() => { setShowCheckoutModal(false); setCheckoutError('') }} aria-label={t.checkoutCancel}>
                <X size={18} />
              </button>
            </div>
            <div className="checkout-modal-summary">
              <span className="eyebrow">{t.checkoutToPay}</span>
              <strong className="checkout-modal-total">{formatPrice(total)}</strong>
            </div>
            <div className="checkout-modal-form">
              <label className="checkout-modal-label">
                {t.checkoutAddress}
                <input type="text" className="checkout-modal-input" placeholder={t.checkoutAddressPlaceholder} value={checkoutForm.address} onChange={(e) => setCheckoutForm((f) => ({ ...f, address: e.target.value }))} autoFocus />
              </label>
              <label className="checkout-modal-label">
                {t.checkoutPhone}
                <input type="tel" className="checkout-modal-input" placeholder={t.checkoutPhonePlaceholder} value={checkoutForm.phone} onChange={(e) => setCheckoutForm((f) => ({ ...f, phone: e.target.value }))} />
              </label>
            </div>
            {checkoutError && <p className="cart-balance-warn" role="alert">{checkoutError}</p>}
            <div className="checkout-modal-actions">
              <button className="button button-secondary" onClick={() => { setShowCheckoutModal(false); setCheckoutError('') }}>{t.checkoutCancel}</button>
              <button className="button button-primary" onClick={handleConfirmOrder} disabled={checkoutBusy}>
                {checkoutBusy ? t.checkoutConfirming : t.checkoutConfirm}
              </button>
            </div>
          </div>
        </div>
      )}
    </StorePageShell>
  )
}

/* ── Favorites ────────────────────────────────────────────── */
export function FavoritesPage({ onNavigate }) {
  const t = useT()
  const { products, loading, error } = useCatalog()
  const [favorites, setFavorites] = useState(readFavorites)
  const [cart, setCart] = useState(readCart)
  const favoriteProducts = products.filter((p) => favorites.includes(p.key) || favorites.includes(p.id))

  useEffect(() => { saveFavorites(favorites); window.dispatchEvent(new Event('bazarkg-store-update')) }, [favorites])
  useEffect(() => { saveCart(cart); window.dispatchEvent(new Event('bazarkg-store-update')) }, [cart])

  async function addToCart(product) {
    setCart((current) => {
      const existing = current.find((item) => item.id === product.key)
      return existing
        ? current.map((item) => item.id === product.key ? { ...item, quantity: item.quantity + 1 } : item)
        : [...current, { id: product.key, quantity: 1 }]
    })
    showPurchaseMessage()
  }

  return (
    <StorePageShell title={t.favoritesTitle} eyebrow={t.favoritesEyebrow} onNavigate={onNavigate}>
      {loading && <div className="account-message">{t.cartLoadingProducts}</div>}
      {error && <div className="account-message">{t.cartLoadError}</div>}
      {!loading && !error && favoriteProducts.length === 0 && <EmptyState icon={Heart} title={t.favoritesEmpty} action={t.favoritesFind} onAction={() => onNavigate('home')} />}
      {!loading && !error && favoriteProducts.length > 0 && (
        <div className="saved-grid">
          {favoriteProducts.map((product) => (
            <article className="saved-product" key={product.key}>
              <div className="saved-image"><img src={product.thumbnail} alt={product.title} /></div>
              <div className="saved-product-info">
                <span className="eyebrow">{product.brand || product.category}</span>
                <h2>{product.title}</h2>
                <div className="saved-actions">
                  <strong>{formatPrice(product.price)}</strong>
                  <button className="add-button" onClick={() => addToCart(product)} aria-label={`Добавить ${product.title} в корзину`}><ShoppingCart size={16} /></button>
                  <button className="favorite-button is-favorite saved-remove" onClick={() => setFavorites((current) => current.filter((id) => id !== product.key && id !== product.id))} aria-label={`Убрать ${product.title} из избранного`}><Heart size={16} fill="currentColor" /></button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </StorePageShell>
  )
}

/* ── Profile ──────────────────────────────────────────────── */
const TOP_UP_OPTIONS = [10, 50, 100, 500]

export function ProfilePage({ onNavigate, initialMode = 'login' }) {
  const t = useT()
  const [account, setAccount] = useState(() => readStorage('bazarkg-account-session', null))
  const [mode, setMode] = useState(initialMode)
  const [form, setForm] = useState({ name: '', email: '', password: '' })
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [googleBusy, setGoogleBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [balance, setBalance] = useState(readBalance)
  const [topUpAmount, setTopUpAmount] = useState('')
  const [topUpBusy, setTopUpBusy] = useState(false)
  const [topUpMsg, setTopUpMsg] = useState('')

  // ── Редактирование профиля ──
  const [editMode, setEditMode] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', bio: '', photoURL: '' })
  const [editBusy, setEditBusy] = useState(false)
  const [editMsg, setEditMsg] = useState('')

  // Sync account from Firebase Auth state (handles page refresh)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      if (firebaseUser) {
        const stored = readStorage('bazarkg-account-session', null)
        if (stored?.id === firebaseUser.uid) {
          setAccount(stored)
          setBalance(readBalance())
        }
      } else {
        setAccount(null)
      }
    })
    return () => unsub()
  }, [])

  useEffect(() => {
    function sync() { setBalance(readBalance()) }
    window.addEventListener('bazarkg-balance-change', sync)
    return () => window.removeEventListener('bazarkg-balance-change', sync)
  }, [])

  async function handleSubmit(event) {
    event.preventDefault()
    setMessage('')
    setBusy(true)
    const email = form.email.trim().toLowerCase()
    try {
      const session = mode === 'register'
        ? await registerUser({ ...form, email })
        : await loginUser({ email, password: form.password })
      // StoreLayout's onAuthStateChanged will set balance — just update local state
      setAccount(session)
      setBalance(session.balance)
      setForm({ name: '', email: '', password: '' })
    } catch (err) {
      setMessage(err.message || 'Не удалось выполнить запрос. Проверьте данные и подключение.')
    } finally {
      setBusy(false)
    }
  }

  async function handleGoogleLogin() {
    setGoogleBusy(true)
    setMessage('')
    try {
      await loginWithGoogle()
      // StoreLayout onAuthStateChanged handles the rest
    } catch (err) {
      setMessage(err.message || 'Не удалось войти через Google.')
    } finally {
      setGoogleBusy(false)
    }
  }

  async function handleSignOut() {
    try {
      await logoutUser()
      clearBalance()
      setAccount(null)
    } catch (err) {
      setMessage(err.message)
    }
  }

  function openEdit() {
    setEditForm({ name: account.name || '', bio: account.bio || '', photoURL: account.photoURL || '' })
    setEditMsg('')
    setEditMode(true)
  }

  async function handleEditSave() {
    if (!editForm.name.trim()) { setEditMsg(t.editProfileNameRequired); return }
    setEditBusy(true)
    setEditMsg('')
    try {
      await updateUserProfile(account.id, {
        name: editForm.name.trim(),
        bio: editForm.bio.trim(),
        photoURL: editForm.photoURL.trim(),
      })
      await updateUserDisplayName(editForm.name.trim())
      const updated = {
        ...account,
        name: editForm.name.trim(),
        bio: editForm.bio.trim(),
        photoURL: editForm.photoURL.trim() || null,
      }
      setAccount(updated)
      localStorage.setItem('bazarkg-account-session', JSON.stringify(updated))
      setEditMode(false)
      setEditMsg('')
    } catch {
      setEditMsg(t.editProfileError)
    } finally {
      setEditBusy(false)
    }
  }

  async function handleTopUp(amount) {
    const parsed = amount === 'custom' ? Number(topUpAmount) : amount
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setTopUpMsg(t.topUpErrorAmount)
      return
    }
    setTopUpBusy(true)
    setTopUpMsg('')
    try {
      await addBalance(parsed)
      setTopUpMsg(`✅ +${formatPrice(parsed)} зачислено!`)
      setTopUpAmount('')
    } catch {
      setTopUpMsg(t.topUpErrorNetwork)
    } finally {
      setTopUpBusy(false)
    }
  }

  return (
    <StorePageShell title={t.profileTitle} eyebrow={t.profileEyebrow} onNavigate={onNavigate} authMode={!account}>
      {account ? (
        <>
          <div className="profile-layout">
          {/* ── account card ── */}
          <section className="profile-card">
            <div className="profile-avatar">
              {account.photoURL
                ? <img src={account.photoURL} alt={account.name} className="profile-avatar-img" />
                : <UserRound size={25} />}
            </div>
            <span className="eyebrow">{t.profileLoggedIn}</span>
            <h2>{account.name || account.email}</h2>
            <p>{account.email}</p>
            {account.bio && <p className="profile-bio">{account.bio}</p>}
            <div className="profile-balance-row">
              <Wallet size={15} />
              <span>{t.profileBalanceLabel}</span>
              <strong>{formatPrice(balance)}</strong>
            </div>
            <div className="profile-actions">
              <button className="button button-primary" onClick={() => onNavigate('cart')}>{t.profileMyOrders}</button>
              <button className="button button-secondary" onClick={openEdit}><Pencil size={14} />{t.profileEdit}</button>
              <button className="button button-secondary" onClick={handleSignOut}><LogOut size={15} />{t.profileSignOut}</button>
            </div>
          </section>

          {/* ── top-up card ── */}
          <section className="topup-card">
            <div className="topup-header">
              <DollarSign size={18} />
              <h3>{t.topUpTitle}</h3>
            </div>
            <p className="topup-desc">{t.topUpDesc}</p>
            <div className="topup-presets">
              {TOP_UP_OPTIONS.map((amt) => (
                <button key={amt} className="topup-preset" onClick={() => handleTopUp(amt)} disabled={topUpBusy}>+${amt}</button>
              ))}
            </div>
            <div className="topup-custom-row">
              <input type="number" min="1" step="1" className="topup-input" placeholder={t.topUpCustomPlaceholder} value={topUpAmount} onChange={(e) => setTopUpAmount(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleTopUp('custom') }} disabled={topUpBusy} />
              <button className="button button-primary topup-submit" onClick={() => handleTopUp('custom')} disabled={topUpBusy || !topUpAmount}>
                {topUpBusy ? t.topUpBusy : t.topUpButton}
              </button>
            </div>
            {topUpMsg && (
              <p className={`topup-msg ${topUpMsg.startsWith('✅') ? 'topup-msg-ok' : 'topup-msg-err'}`}>{topUpMsg}</p>
            )}
          </section>
        </div>

        {/* ── Модальное окно редактирования профиля ── */}
        {editMode && (
          <div className="checkout-modal-backdrop" role="dialog" aria-modal="true" aria-label={t.editProfileTitle}>
            <div className="checkout-modal">
              <div className="checkout-modal-header">
                <h2>{t.editProfileTitle}</h2>
                <button className="icon-button" onClick={() => setEditMode(false)} aria-label={t.editProfileCancel}><X size={18} /></button>
              </div>
              <div className="edit-avatar-preview">
                {editForm.photoURL
                  ? <img src={editForm.photoURL} alt="avatar preview" className="edit-avatar-img" />
                  : <div className="profile-avatar edit-avatar-placeholder"><Camera size={22} /></div>}
              </div>
              <div className="checkout-modal-form">
                <label className="checkout-modal-label">
                  {t.editProfileName}
                  <input type="text" className="checkout-modal-input" placeholder={t.editProfileNamePlaceholder} value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} autoFocus />
                </label>
                <label className="checkout-modal-label">
                  {t.editProfileAvatarUrl}
                  <input type="url" className="checkout-modal-input" placeholder={t.editProfileAvatarPlaceholder} value={editForm.photoURL} onChange={(e) => setEditForm((f) => ({ ...f, photoURL: e.target.value }))} />
                </label>
                <label className="checkout-modal-label">
                  {t.editProfileBio}
                  <textarea className="checkout-modal-input checkout-modal-textarea" placeholder={t.editProfileBioPlaceholder} rows={3} value={editForm.bio} onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))} />
                </label>
              </div>
              {editMsg && <p className="cart-balance-warn" role="alert">{editMsg}</p>}
              <div className="checkout-modal-actions">
                <button className="button button-secondary" onClick={() => setEditMode(false)}>{t.editProfileCancel}</button>
                <button className="button button-primary" onClick={handleEditSave} disabled={editBusy}>
                  {editBusy ? t.editProfileSaving : t.editProfileSave}
                </button>
              </div>
            </div>
          </div>
        )}
        </>
      ) : (
        <section className="auth-panel">
          <div className="auth-tabs" role="tablist" aria-label="Авторизация">
            <button className={mode === 'login' ? 'selected' : ''} role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setMessage(''); onNavigate('login') }}>{t.authLoginTab}</button>
            <button className={mode === 'register' ? 'selected' : ''} role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setMessage(''); onNavigate('register') }}>{t.authRegisterTab}</button>
          </div>
          <h2>{mode === 'login' ? t.authWelcome : t.authCreate}</h2>
          <p className="auth-description">{t.authDescription}</p>
          <form className="auth-form" onSubmit={handleSubmit}>
            {mode === 'register' && (
              <label>{t.authName}
                <input type="text" value={form.name} onChange={(e) => setForm((c) => ({ ...c, name: e.target.value }))} autoComplete="name" required minLength={2} placeholder={t.authNamePlaceholder} />
              </label>
            )}
            <label>{t.authEmail}
              <input type="email" value={form.email} onChange={(e) => setForm((c) => ({ ...c, email: e.target.value }))} autoComplete="email" required placeholder={t.authEmailPlaceholder} />
            </label>
            <label>{t.authPassword}
              <div className="password-field">
                <input type={showPassword ? 'text' : 'password'} value={form.password} onChange={(e) => setForm((c) => ({ ...c, password: e.target.value }))} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} placeholder={t.authPasswordPlaceholder} />
                <button type="button" className="password-toggle" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? t.authHidePassword : t.authShowPassword}>
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </label>
            {message && <p className="auth-message" role="status">{message}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={busy}>{busy ? t.authBusy : mode === 'login' ? t.authSubmitLogin : t.authSubmitRegister}</button>
          </form>

          <div className="auth-divider"><span>{t.authDivider}</span></div>

          <button type="button" className="button google-signin-btn" onClick={handleGoogleLogin} disabled={googleBusy}>
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
              <path fill="none" d="M0 0h48v48H0z"/>
            </svg>
            {googleBusy ? t.authBusy : t.authGoogleButton}
          </button>

          <p className="auth-note">{t.authNote}</p>
        </section>
      )}
    </StorePageShell>
  )
}
