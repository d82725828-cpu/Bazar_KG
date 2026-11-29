/**
 * Запускает React-приложение и монтирует его в страницу.
 */
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './firebase.js' // initialise Firebase + Analytics
import './index.css'
import App from './App.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)