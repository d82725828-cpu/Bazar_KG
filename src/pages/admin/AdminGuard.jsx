/**
 * Проверяет права администратора для защищённых маршрутов.
 */
import { useEffect, useState } from 'react'
import { Navigate, Outlet } from 'react-router-dom'
import { checkAdminSession } from '../../services/adminApi.js'

export default function AdminGuard() {
  const [authorized, setAuthorized] = useState(null)

  useEffect(() => {
    let active = true
    checkAdminSession()
      .then((valid) => { if (active) setAuthorized(valid) })
      .catch(() => { if (active) setAuthorized(false) })
    return () => { active = false }
  }, [])

  if (authorized === null) return <main className="admin-loading">Проверяем доступ...</main>
  return authorized ? <Outlet /> : <Navigate to="/admin/login" replace />
}