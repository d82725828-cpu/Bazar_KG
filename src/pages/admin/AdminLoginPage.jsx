/**
 * Отображает и обрабатывает вход администратора.
 */
import { useState } from 'react'
import { ArrowLeft, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { loginAdmin } from '../../services/adminApi.js'
import '../../styles/storefront.css'

export default function AdminLoginPage() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await loginAdmin(email, password)
      navigate('/admin', { replace: true })
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="admin-login-page">
      <header className="admin-login-header">
        <Link className="brand" to="/">
          <span className="brand-mark"><ShieldCheck size={17} /></span>
          <span>Bazar<span className="brand-accent">KG</span></span>
        </Link>
        <Link className="admin-return-link" to="/"><ArrowLeft size={15} />На сайт</Link>
      </header>
      <section className="admin-login-panel">
        <div className="admin-login-icon"><KeyRound size={20} /></div>
        <span className="eyebrow">ЗАКРЫТЫЙ РАЗДЕЛ</span>
        <h1>Вход администратора</h1>
        <p>Введите учётные данные администратора.</p>
        <form className="admin-login-form" onSubmit={handleSubmit}>
          <label>Email
            <input type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required />
          </label>
          <label>Пароль
            <div className="password-field">
              <input
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </label>
          {error && <p className="admin-error" role="alert">{error}</p>}
          <button className="button button-primary admin-submit" type="submit" disabled={submitting}>
            {submitting ? 'Проверяем...' : 'Войти в панель'}
          </button>
        </form>
      </section>
    </main>
  )
}
