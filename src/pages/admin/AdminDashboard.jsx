/**
 * Отображает панель управления магазином.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft, BarChart2, ChevronRight, ClipboardList, LayoutDashboard,
  Languages, LogOut, Menu, PackagePlus, Pencil, Plus, RefreshCw, Users,
  ShieldCheck, Trash2, X,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { fetchOrders, fetchProducts, fetchUsers, updateOrderStatus } from '../../services/api.js'
import {
  createAdminProduct, deleteAdminProduct, logoutAdmin, translateAdminProductTitles,
  updateAdminProduct, updateAdminProductTranslations,
} from '../../services/adminApi.js'
import { formatPrice } from '../../utils/catalog.js'
import AdminAnalytics from './AdminAnalytics.jsx'
import '../../styles/storefront.css'

const emptyProduct = { title: '', title_ky: '', title_en: '', category: '', brand: '', price: '', rating: '0', thumbnail: '', color: '', description: '' }
const PRODUCT_TITLE_LANGUAGES = ['ru', 'ky', 'en']

const NAV_ITEMS = [
  { id: 'analytics', label: 'Аналитика', icon: BarChart2 },
  { id: 'orders', label: 'Заказы', icon: ClipboardList },
  { id: 'users', label: 'Пользователи', icon: Users },
  { id: 'products', label: 'Управление магазином', icon: LayoutDashboard },
]

const ORDER_STATUS = {
  new:        { label: 'Новый',      color: '#3790ff' },
  processing: { label: 'В работе',   color: '#e3af13' },
  done:       { label: 'Выполнен',   color: '#21965b' },
  cancelled:  { label: 'Отменён',    color: '#d84352' },
}

export default function AdminDashboard() {
  const navigate = useNavigate()
  const [section, setSection] = useState('analytics')
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [products, setProducts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [ordersError, setOrdersError] = useState('')
  const [users, setUsers] = useState([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState('')
  const [expandedOrder, setExpandedOrder] = useState(null)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyProduct)
  const [saving, setSaving] = useState(false)
  const [translating, setTranslating] = useState(false)
  const [translationProgress, setTranslationProgress] = useState(0)
  const [message, setMessage] = useState('')

  const duplicateIds = useMemo(() => {
    const counts = new Map()
    products.forEach((p) => counts.set(p.id, (counts.get(p.id) || 0) + 1))
    return new Set([...counts].filter(([, c]) => c > 1).map(([id]) => id))
  }, [products])

  const untranslatedProductCount = useMemo(() => products.filter((product) =>
    PRODUCT_TITLE_LANGUAGES.some((language) => !String(product[`title_${language}`] || '').trim()),
  ).length, [products])

  async function loadProducts(showLoading = false) {
    if (showLoading) { setLoading(true); setError('') }
    try {
      setProducts(await fetchProducts())
    } catch {
      setError('Не удалось загрузить товары из Firebase Firestore.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchProducts()
      .then((items) => { if (active) setProducts(items) })
      .catch(() => { if (active) setError('Не удалось загрузить товары из Firebase Firestore.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  function openCreateForm() { setEditing(null); setForm(emptyProduct); setFormOpen(true); setMessage('') }

  function openEditForm(product) {
    if (duplicateIds.has(product.id)) return
    setEditing(product)
    setForm({
      title: product.title_ru || product.title || '',
      title_ky: product.title_ky || '',
      title_en: product.title_en || '',
      category: product.category || '', brand: product.brand || '',
      price: String(product.price ?? ''), rating: String(product.rating ?? '0'),
      thumbnail: product.thumbnail || '', color: product.color || '', description: product.description || '',
    })
    setFormOpen(true)
    setMessage('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true); setMessage('')
    try {
      const title = form.title.trim()
      const titleChanged = Boolean(editing && title !== (editing.title_ru || editing.title || ''))
      const languages = ['ky', 'en'].filter((language) => {
        if (!titleChanged) return !form[`title_${language}`].trim()
        const value = form[`title_${language}`].trim()
        return !value || value === (editing?.[`title_${language}`] || '')
      })
      const translated = languages.length
        ? (await translateAdminProductTitles([{ title, languages }]))[0]
        : {}
      const titleKy = form.title_ky.trim()
      const titleEn = form.title_en.trim()
      const manualTitleKy = titleChanged && titleKy && titleKy !== (editing?.title_ky || '')
      const manualTitleEn = titleChanged && titleEn && titleEn !== (editing?.title_en || '')
      const localizedTitleKy = titleChanged
        ? (manualTitleKy ? titleKy : translated.title_ky || titleKy)
        : titleKy || translated.title_ky || ''
      const localizedTitleEn = titleChanged
        ? (manualTitleEn ? titleEn : translated.title_en || titleEn)
        : titleEn || translated.title_en || ''
      const product = {
        ...form,
        title,
        title_ru: title,
        title_ky: localizedTitleKy,
        title_en: localizedTitleEn,
        price: Number(form.price),
        rating: Number(form.rating) || 0,
        brand: form.brand.trim(),
        color: form.color.trim(),
      }
      if (editing) await updateAdminProduct(editing.id, product)
      else await createAdminProduct(product)
      setFormOpen(false)
      await loadProducts()
    } catch (err) {
      setMessage(err.message)
    } finally {
      setSaving(false)
    }
  }

  async function handleTranslateExistingProducts() {
    const pending = products.filter((product) =>
      PRODUCT_TITLE_LANGUAGES.some((language) => !String(product[`title_${language}`] || '').trim()),
    )
    if (!pending.length) return

    setTranslating(true)
    setTranslationProgress(0)
    setMessage('')
    try {
      for (let offset = 0; offset < pending.length; offset += 20) {
        const batch = pending.slice(offset, offset + 20)
        const translations = await translateAdminProductTitles(batch.map((product) => ({
          id: product.id,
          title: product.title_ru || product.title,
          languages: PRODUCT_TITLE_LANGUAGES.filter((language) => !String(product[`title_${language}`] || '').trim()),
        })))
        await updateAdminProductTranslations(translations)
        setTranslationProgress(Math.min(offset + batch.length, pending.length))
      }
      await loadProducts()
      setMessage(`Перевод названий завершён: ${pending.length} товаров.`)
    } catch (err) {
      await loadProducts()
      setMessage(`Не удалось перевести товары: ${err.message}`)
    } finally {
      setTranslating(false)
    }
  }

  async function handleDelete(product) {
    if (duplicateIds.has(product.id) || !window.confirm(`Удалить товар «${product.title}»?`)) return
    setMessage('')
    try {
      await deleteAdminProduct(product.id)
      await loadProducts()
    } catch (err) {
      setMessage(err.message)
    }
  }

  async function handleLogout() {
    await logoutAdmin().catch(() => {})
    navigate('/admin/login', { replace: true })
  }

  async function loadOrders() {
    setOrdersLoading(true)
    setOrdersError('')
    try {
      const data = await fetchOrders()
      setOrders([...data].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)))
    } catch {
      setOrdersError('Не удалось загрузить заказы.')
    } finally {
      setOrdersLoading(false)
    }
  }

  async function loadUsers() {
    setUsersLoading(true)
    setUsersError('')
    try {
      setUsers(await fetchUsers())
    } catch (error) {
      if (error.code === 'permission-denied') {
        setUsersError('Firestore Rules запрещают читать коллекцию users (permission-denied). В Firebase Console разрешите чтение users только для администраторского аккаунта.')
      } else {
        setUsersError(`Не удалось загрузить пользователей из Firebase Firestore${error.code ? ` (${error.code})` : ''}: ${error.message}`)
      }
    } finally {
      setUsersLoading(false)
    }
  }

  function navTo(id) {
    setSection(id)
    setSidebarOpen(false)
    if (id === 'orders') loadOrders()
    if (id === 'users') loadUsers()
  }

  return (
    <div className="admin-page admin-with-sidebar">

      {/* ── Sidebar ── */}
      <aside className={`admin-sidebar ${sidebarOpen ? 'is-open' : ''}`} aria-label="Навигация панели">
        {/* brand */}
        <div className="asb-brand">
          <Link className="brand" to="/">
            <span className="brand-mark"><ShieldCheck size={16} /></span>
            <span>Bazar<span className="brand-accent">KG</span></span>
          </Link>
          <button className="icon-button asb-close" onClick={() => setSidebarOpen(false)} aria-label="Закрыть меню">
            <X size={16} />
          </button>
        </div>

        <p className="asb-section-label">Главное меню</p>
        <nav className="asb-nav">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              className={`asb-nav-item ${section === id ? 'is-active' : ''}`}
              onClick={() => navTo(id)}
              aria-current={section === id ? 'page' : undefined}
            >
              <Icon size={16} />
              <span>{label}</span>
              <ChevronRight size={13} className="asb-chevron" />
            </button>
          ))}
        </nav>

        <div className="asb-footer">
          <button className="asb-nav-item asb-logout" onClick={handleLogout}>
            <LogOut size={16} />
            <span>Выйти</span>
          </button>
          <button className="asb-nav-item" onClick={() => navigate('/')}>
            <ArrowLeft size={16} />
            <span>На сайт</span>
          </button>
        </div>
      </aside>

      {/* overlay for mobile */}
      {sidebarOpen && (
        <div
          className="admin-sidebar-overlay"
          aria-hidden="true"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* ── Main area ── */}
      <div className="admin-main">
        {/* top bar */}
        <header className="admin-header">
          <div className="admin-header-left">
            <button
              className="icon-button asb-toggle"
              onClick={() => setSidebarOpen((o) => !o)}
              aria-label="Открыть меню"
            >
              <Menu size={20} />
            </button>
            <div className="admin-breadcrumb">
              <span className="eyebrow">Панель управления</span>
              <h1 className="admin-page-title">
                {NAV_ITEMS.find((n) => n.id === section)?.label}
              </h1>
            </div>
          </div>
          <div className="admin-header-actions">
            <span className="admin-role">Администратор</span>
            <button className="button button-secondary" onClick={() => navigate('/')}><ArrowLeft size={14} />На сайт</button>
            <button className="icon-button" onClick={handleLogout} aria-label="Выйти" title="Выйти"><LogOut size={17} /></button>
          </div>
        </header>

        {/* ── Section: Products ── */}
        {section === 'products' && (
          <section className="admin-content">
            <div className="admin-title-row">
              <div>
                <span className="eyebrow">УПРАВЛЕНИЕ МАГАЗИНОМ</span>
                <h2 className="admin-section-h2">Товары</h2>
                <p>{products.length} товаров в Firebase Firestore</p>
              </div>
              <div className="admin-toolbar">
                <button className="button button-secondary" onClick={handleTranslateExistingProducts} disabled={loading || translating || untranslatedProductCount === 0}>
                  <Languages size={14} />{translating ? `Переводим ${translationProgress}/${untranslatedProductCount}...` : `Перевести (${untranslatedProductCount})`}
                </button>
                <button className="button button-secondary" onClick={() => loadProducts(true)} disabled={loading}><RefreshCw size={14} />Обновить</button>
                <button className="button button-primary" onClick={openCreateForm}><Plus size={15} />Добавить товар</button>
              </div>
            </div>

            {message && <p className="admin-message" role="status">{message}</p>}
            {error && <p className="admin-error" role="alert">{error}</p>}

            <section className="admin-table-wrap" aria-label="Таблица товаров">
              {loading ? <div className="admin-loading">Загружаем товары...</div> : (
                <table className="admin-product-table">
                  <thead><tr><th>Товар</th><th>Категория</th><th>Цена</th><th>Рейтинг</th><th>Действия</th></tr></thead>
                  <tbody>
                    {products.map((product) => {
                      const duplicate = duplicateIds.has(product.id)
                      return (
                        <tr key={product.key}>
                          <td className="admin-product-cell">
                            <img src={product.thumbnail} alt="" />
                            <span>
                              <strong>{product.title}</strong>
                              <small>ID {product.id}{duplicate ? ' · повторяющийся ID' : ''}</small>
                            </span>
                          </td>
                          <td>{product.category}</td>
                          <td>{formatPrice(product.price, 2)}</td>
                          <td>{Number(product.rating).toFixed(1)}</td>
                          <td className="admin-row-actions">
                            <button className="icon-button" onClick={() => openEditForm(product)} disabled={duplicate} aria-label={`Изменить ${product.title}`} title={duplicate ? 'Повторяющийся ID' : 'Изменить'}><Pencil size={15} /></button>
                            <button className="icon-button admin-delete" onClick={() => handleDelete(product)} disabled={duplicate} aria-label={`Удалить ${product.title}`} title={duplicate ? 'Повторяющийся ID' : 'Удалить'}><Trash2 size={15} /></button>
                          </td>
                        </tr>
                      )
                    })}
                    {!products.length && <tr><td colSpan="5" className="admin-empty">Товаров пока нет.</td></tr>}
                  </tbody>
                </table>
              )}
            </section>
            <p className="admin-data-note"><PackagePlus size={14} /> Изменения сохраняются в Firebase Firestore. У записей с повторяющимися ID действия недоступны.</p>
          </section>
        )}

        {/* ── Section: Analytics ── */}
        {section === 'analytics' && (
          <section className="admin-content">
            <AdminAnalytics products={products} />
          </section>
        )}

        {section === 'users' && (
          <section className="admin-content">
            <div className="admin-title-row">
              <div>
                <span className="eyebrow">АККАУНТЫ МАГАЗИНА</span>
                <h2 className="admin-section-h2">Пользователи</h2>
                <p>{users.length} профилей в Firebase Firestore · коллекция users</p>
              </div>
              <div className="admin-toolbar">
                <button className="button button-secondary" onClick={loadUsers} disabled={usersLoading}>
                  <RefreshCw size={14} />Обновить
                </button>
              </div>
            </div>
            {usersError && <p className="admin-error" role="alert">{usersError}</p>}
            <section className="admin-table-wrap" aria-label="Пользователи Firebase">
              {usersLoading ? <div className="admin-loading">Загружаем пользователей...</div> : (
                <table className="admin-product-table">
                  <thead><tr><th>Имя</th><th>Email</th><th>Баланс</th><th>Дата регистрации</th><th>UID Firebase Auth</th></tr></thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td>{user.name || '—'}</td>
                        <td>{user.email || '—'}</td>
                        <td>{formatPrice(Number(user.balance) || 0)}</td>
                        <td>{user.createdAt ? new Date(user.createdAt).toLocaleDateString('ru') : '—'}</td>
                        <td>{user.id}</td>
                      </tr>
                    ))}
                    {!usersLoading && !usersError && !users.length && <tr><td colSpan="5" className="admin-empty">Пользователей пока нет. Профили появятся после регистрации в приложении.</td></tr>}
                  </tbody>
                </table>
              )}
            </section>
            <p className="admin-data-note"><Users size={14} /> Пароли хранятся только в Firebase Authentication и здесь не отображаются.</p>
          </section>
        )}

        {/* ── Section: Orders ── */}
        {section === 'orders' && (
          <section className="admin-content">
            <div className="admin-title-row">
              <div>
                <span className="eyebrow">ЗАКАЗЫ МАГАЗИНА</span>
                <h2 className="admin-section-h2">Заказы</h2>
                <p>{orders.length} заказов в системе</p>
              </div>
              <div className="admin-toolbar">
                <button className="button button-secondary" onClick={loadOrders} disabled={ordersLoading}><RefreshCw size={14} />Обновить</button>
              </div>
            </div>
            {ordersError && <p className="admin-error" role="alert">{ordersError}</p>}
            {ordersLoading && <div className="admin-loading">Загружаем заказы...</div>}
            {!ordersLoading && !ordersError && orders.length === 0 && (
              <div className="admin-empty">Заказов пока нет. Они появятся здесь после оформления покупок.</div>
            )}
            {!ordersLoading && orders.length > 0 && (
              <div className="orders-list">
                {orders.map((order) => {
                  const st = ORDER_STATUS[order.status] || ORDER_STATUS.new
                  const isOpen = expandedOrder === order.id
                  return (
                    <div key={order.id} className={`order-card ${isOpen ? 'is-open' : ''}`}>
                      <div className="order-card-head" onClick={() => setExpandedOrder(isOpen ? null : order.id)}>
                        <div className="order-card-meta">
                          <span className="order-id">#{order.id}</span>
                          <span className="order-user">{order.userName || 'Гость'}</span>
                          <span className="order-date">{order.createdAt ? new Date(order.createdAt).toLocaleString('ru') : '—'}</span>
                        </div>
                        <div className="order-card-right">
                          <span className="order-total">{formatPrice(order.total)}</span>
                          <span className="order-status-badge" style={{ '--st-color': st.color }}>{st.label}</span>
                          <select
                            className="order-status-select"
                            value={order.status || 'new'}
                            onClick={(e) => e.stopPropagation()}
                            onChange={async (e) => {
                              const newStatus = e.target.value
                              try {
                                await updateOrderStatus(order.id, newStatus)
                                setOrders((prev) => prev.map((o) => o.id === order.id ? { ...o, status: newStatus } : o))
                              } catch { /* ignore */ }
                            }}
                          >
                            {Object.entries(ORDER_STATUS).map(([key, val]) => (
                              <option key={key} value={key}>{val.label}</option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {isOpen && Array.isArray(order.items) && (
                        <div className="order-items">
                          {order.items.map((item, i) => (
                            <div key={i} className="order-item-row">
                              {item.thumbnail && <img src={item.thumbnail} alt="" />}
                              <span className="order-item-title">{item.title}</span>
                              <span className="order-item-qty">× {item.quantity}</span>
                              <span className="order-item-price">{formatPrice(item.price * item.quantity)}</span>
                            </div>
                          ))}
                          <div className="order-items-total">Итого: <strong>{formatPrice(order.total)}</strong></div>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* ── Modal ── */}
      {formOpen && (
        <div className="admin-modal-backdrop" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setFormOpen(false) }}>
          <section className="admin-modal" role="dialog" aria-modal="true" aria-labelledby="admin-form-title">
            <div className="admin-modal-heading">
              <h2 id="admin-form-title">{editing ? 'Изменить товар' : 'Новый товар'}</h2>
              <button className="icon-button" onClick={() => setFormOpen(false)} aria-label="Закрыть форму"><X size={17} /></button>
            </div>
            <form className="admin-product-form" onSubmit={handleSubmit}>
              <label>Название (русский)<input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
              <div className="admin-form-grid">
                <label>Название (кыргызский)<input value={form.title_ky} onChange={(e) => setForm({ ...form, title_ky: e.target.value })} /></label>
                <label>Название (английский)<input value={form.title_en} onChange={(e) => setForm({ ...form, title_en: e.target.value })} /></label>
              </div>
              <div className="admin-form-grid">
                <label>Категория<input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} /></label>
                <label>Бренд<input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></label>
                <label>Цена, USD<input type="number" min="0" step="0.01" required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} /></label>
                <label>Рейтинг<input type="number" min="0" max="5" step="0.1" value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })} /></label>
                <label>Цвет<input value={form.color} onChange={(e) => setForm({ ...form, color: e.target.value })} /></label>
                <label>URL изображения<input type="url" value={form.thumbnail} onChange={(e) => setForm({ ...form, thumbnail: e.target.value })} /></label>
              </div>
              <label>Описание<textarea rows="4" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
              {message && <p className="admin-error" role="alert">{message}</p>}
              <div className="admin-form-actions">
                <button className="button button-secondary" type="button" onClick={() => setFormOpen(false)}>Отмена</button>
                <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Сохраняем...' : 'Сохранить'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  )
}
