/**
 * Реализует интерфейс витрины товаров.
 */
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, Menu, Moon, Search, ShoppingBag, ShoppingCart, Sun, UserRound, X } from 'lucide-react'
import { prettyCategory } from '../../utils/catalog.js'

const currentYear = new Date().getFullYear()
const accentOptions = [
  { id: 'blue', label: 'Синий' },
  { id: 'yellow', label: 'Жёлтый' },
  { id: 'green', label: 'Зелёный' },
  { id: 'red', label: 'Красный' },
]

function AccentSwitcher({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef(null)
  const current = accentOptions.find((option) => option.id === value) || accentOptions[0]

  useEffect(() => {
    if (!open) return undefined
    function handleClickOutside(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  return (
    <div className={`accent-switcher ${open ? 'is-open' : ''}`} ref={wrapperRef}>
      <button
        type="button"
        className="accent-trigger"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Акцентный цвет: ${current.label}`}
        aria-expanded={open}
        aria-haspopup="true"
        title={current.label}
      >
        <span className={`accent-trigger-dot accent-swatch-${current.id}`} />
        <ChevronDown size={11} className="accent-trigger-icon" />
      </button>
      {open && (
        <div className="accent-menu" role="group" aria-label="Цвет акцента">
          {accentOptions.map((option) => (
            <button
              key={option.id}
              type="button"
              className={`accent-option accent-swatch-${option.id} ${value === option.id ? 'is-selected' : ''}`}
              onClick={() => { onChange(option.id); setOpen(false) }}
              aria-label={option.label}
              title={option.label}
              aria-pressed={value === option.id}
            />
          ))}
        </div>
      )}
    </div>
  )
}

export function StoreHeader({ t, query, onQueryChange, cartCount, favoriteCount, onNavigate = () => {}, authenticated, accent, theme, language, menuOpen, onMenuToggle, onThemeToggle, onAccentChange, onLanguageChange }) {
  return <>
    <div className="promo-strip" aria-label="Promotion banner">
      <div className="promo-inner">
        <span className="promo-tag">{t.promoTag}</span>
        <span className="promo-message">{t.promoMessage}</span>
        <button className="promo-button">{t.promoBuy}</button>
      </div>
    </div>
    <header className="site-header"><div className="header-inner">
      <a className="brand" href="#top" onClick={(event) => { event.preventDefault(); onNavigate('home') }} aria-label="BazarKG home"><span className="brand-mark"><ShoppingBag size={17} strokeWidth={2.5} /></span><span>Bazar<span className="brand-accent">KG</span></span></a>
      <label className="search-box"><Search size={16} aria-hidden="true" /><input value={query} onChange={(event) => onQueryChange(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter') onNavigate('catalog') }} placeholder={t.search} aria-label={t.search} /><kbd>/</kbd></label>
      <nav className={`header-nav ${menuOpen ? 'is-open' : ''}`} aria-label="Main navigation">
        <button className="nav-link" onClick={() => onNavigate('catalog')}>{t.catalog}</button>
        <button className="nav-link" onClick={() => onNavigate('favorites')}>{t.favorites}<span className="nav-count">{favoriteCount || ''}</span></button>
        <div className="mobile-page-links">
          <button onClick={() => onNavigate('cart')}><ShoppingCart size={15} />{t.cart}</button>
          {authenticated
            ? <button onClick={() => onNavigate('profile')}><UserRound size={15} />{t.account}</button>
            : <><button onClick={() => onNavigate('login')}>{t.login}</button><button onClick={() => onNavigate('register')}>{t.register}</button></>}
        </div>
        <div className="mobile-preferences">
          <div className="language-switcher" aria-label="Language">{['ru', 'ky', 'en'].map((code) => <button key={code} className={language === code ? 'selected' : ''} onClick={() => onLanguageChange(code)} aria-pressed={language === code}>{code}</button>)}</div>
          <button className="mobile-theme-button" onClick={onThemeToggle}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}{theme === 'dark' ? t.lightTheme : t.darkTheme}</button>
        </div>
        <div className="mobile-accent-preferences"><span>{t.accentColor}</span><AccentSwitcher value={accent} onChange={onAccentChange} /></div>
      </nav>
      <div className="header-actions">
        <div className="language-switcher" aria-label="Language">{['ru', 'ky', 'en'].map((code) => <button key={code} className={language === code ? 'selected' : ''} onClick={() => onLanguageChange(code)} aria-pressed={language === code}>{code}</button>)}</div>
        <span className="header-divider" />
        <AccentSwitcher value={accent} onChange={onAccentChange} />
        <span className="header-divider" />
        <button className="icon-button" onClick={onThemeToggle} aria-label="Toggle color theme" title={theme === 'dark' ? t.lightTheme : t.darkTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
        {authenticated
          ? <button className="icon-button profile-trigger" onClick={() => onNavigate('profile')} aria-label={t.account} title={t.account}><UserRound size={18} /></button>
          : <div className="auth-actions"><button className="header-auth-link" onClick={() => onNavigate('login')}>{t.login}</button><button className="header-auth-link header-register-link" onClick={() => onNavigate('register')}>{t.register}</button></div>}
        <button className="icon-button cart-button" onClick={() => onNavigate('cart')} aria-label={`${t.cart}, ${cartCount}`} title={t.cart}><ShoppingCart size={17} />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
      </div>
      <button className="mobile-menu-button icon-button" onClick={onMenuToggle} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X /> : <Menu />}</button>
    </div></header>
  </>
}

export function HeroBanner({ t, onBrowse, onOpenDetails }) {
  return <section id="top" className="hero-banner"><img className="hero-image" src="https://images.unsplash.com/photo-1496181133206-80ce9b88a853?auto=format&fit=crop&w=1800&q=85" alt="Ноутбук на рабочем столе" /><div className="hero-shade" /><div className="hero-copy"><span className="eyebrow hero-eyebrow"><span className="status-dot" />{t.eyebrow}</span><h1>{t.heroTitle}</h1><p>{t.heroText}</p><div className="hero-actions"><button className="button button-primary hero-button" onClick={onBrowse}>{t.browse}<ArrowUpRight size={16} /></button>{onOpenDetails && <button className="button button-secondary hero-button" onClick={onOpenDetails}>{t.learnMore}<ArrowUpRight size={16} /></button>}</div></div><div className="hero-index"><span>01</span><i /><span>03</span></div><div className="hero-caption">BISHKEK&nbsp; / &nbsp;42°52' N</div></section>
}

export function SectionHeading({ eyebrow, title }) { return <div className="section-heading"><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div> }

export function CategoryStrip({ categories, active, onSelect, t, language }) {
  const options = [{ slug: 'all', name: t.all }, ...categories.map((slug) => ({ slug, name: prettyCategory(slug, language) }))]
  return <div className="category-strip" role="group" aria-label={t.categories}>{options.map((item, index) => <button key={item.slug} className={`category-chip ${active === item.slug ? 'selected' : ''}`} onClick={() => onSelect(item.slug)} aria-pressed={active === item.slug}><span className="category-number">{String(index + 1).padStart(2, '0')}</span>{item.name}<ArrowUpRight size={13} /></button>)}</div>
}

export function Footer({ t }) { return <footer className="site-footer"><div className="footer-inner"><a className="brand footer-brand" href="#top"><span className="brand-mark"><ShoppingBag size={16} /></span><span>Bazar<span className="brand-accent">KG</span></span></a><p>{t.location} <span>·</span> {currentYear}</p><a className="footer-top" href="#top">{t.top} <ArrowUpRight size={14} /></a></div></footer> }