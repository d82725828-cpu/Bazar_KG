/**
 * Отображает виджет баланса пользователя.
 */
import { useEffect, useState } from 'react'
import { Wallet } from 'lucide-react'
import { readBalance } from '../../features/balance/storage.js'

function fmt(amount) {
  if (amount >= 1_000_000_000) return `$${(amount / 1_000_000_000).toFixed(2)}B`
  if (amount >= 1_000_000)     return `$${(amount / 1_000_000).toFixed(2)}M`
  if (amount >= 1_000)         return `$${(amount / 1_000).toFixed(1)}K`
  return `$${amount.toFixed(2)}`
}

export default function BalanceWidget() {
  const [balance, setBalance] = useState(() => readBalance())
  const [flash, setFlash] = useState(null) // 'up' | 'down'

  useEffect(() => {
    let prev = readBalance()
    function sync() {
      const next = readBalance()
      if (next !== prev) {
        setFlash(next > prev ? 'up' : 'down')
        prev = next
        setTimeout(() => setFlash(null), 900)
      }
      setBalance(next)
    }
    window.addEventListener('bazarkg-balance-change', sync)
    return () => window.removeEventListener('bazarkg-balance-change', sync)
  }, [])

  return (
    <div
      className={`balance-widget ${flash ? `balance-${flash}` : ''}`}
      aria-live="polite"
      aria-label={`Ваш баланс: ${fmt(balance)}`}
    >
      <div className="balance-icon"><Wallet size={14} /></div>
      <div className="balance-body">
        <span className="balance-label">Баланс</span>
        <span className="balance-amount">{fmt(balance)}</span>
      </div>
    </div>
  )
}
