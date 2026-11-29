/**
 * Корневой компонент приложения: определяет маршрутизацию страниц интернет-магазина.
 */
import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import StoreLayout from './components/layout/StoreLayout.jsx'
import CatalogPage from './pages/CatalogPage.jsx'
import HomePage from './pages/HomePage.jsx'
import ProductPage from './pages/ProductPage.jsx'
import { CartPage, FavoritesPage, ProfilePage } from './pages/StorePages.jsx'
import AdminGuard from './pages/admin/AdminGuard.jsx'
import AdminDashboard from './pages/admin/AdminDashboard.jsx'
import AdminLoginPage from './pages/admin/AdminLoginPage.jsx'

function ScrollToTop() {
  const { pathname } = useLocation()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return null
}

function RoutedApp() {
  const routerNavigate = useNavigate()
  const navigate = (page, productKey) => {
    const routes = {
      home: '/',
      catalog: '/catalog',
      product: `/product/${encodeURIComponent(productKey || '1')}`,
      second: `/product/${encodeURIComponent(productKey || '1')}`,
      cart: '/cart',
      favorites: '/favorites',
      profile: '/profile',
      login: '/login',
      register: '/register',
      adminLogin: '/admin/login',
    }
    routerNavigate(routes[page] || '/')
  }

  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route element={<AdminGuard />}>
          <Route path="/admin" element={<AdminDashboard />} />
        </Route>
        <Route element={<StoreLayout onNavigate={navigate} />}>
          <Route path="/" element={<HomePage onNavigate={navigate} />} />
          <Route path="/catalog" element={<CatalogPage onNavigate={navigate} />} />
          <Route path="/product/:id" element={<ProductPage onBack={() => navigate('catalog')} onNavigate={navigate} />} />
          <Route path="/cart" element={<CartPage onNavigate={navigate} />} />
          <Route path="/favorites" element={<FavoritesPage onNavigate={navigate} />} />
          <Route path="/profile" element={<ProfilePage onNavigate={navigate} />} />
          <Route path="/login" element={<ProfilePage key="login" initialMode="login" onNavigate={navigate} />} />
          <Route path="/register" element={<ProfilePage key="register" initialMode="register" onNavigate={navigate} />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}

function App() {
  return <BrowserRouter><RoutedApp /></BrowserRouter>
}

export default App
