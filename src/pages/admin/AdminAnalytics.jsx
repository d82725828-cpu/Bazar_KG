/**
 * Отображает страницу аналитики администратора.
 */
import { useMemo } from 'react'
import { TrendingUp, ShoppingBag, DollarSign, Award } from 'lucide-react'
import { formatPrice } from '../../utils/catalog.js'

/* ─── helpers ─────────────────────────────────────────────── */

// Deterministic pseudo-random seeded on index so numbers stay stable
function seeded(seed) {
  let s = seed
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff
    return (s >>> 0) / 0xffffffff
  }
}

const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек']

function buildVisitData() {
  const rng = seeded(42)
  return MONTHS.map((month, i) => ({
    month,
    visits: Math.round(8000 + rng() * 14000 + Math.sin(i * 0.55) * 3000),
  }))
}

function buildMonthlyRevenue(products) {
  const rng = seeded(77)
  return MONTHS.map((month) => ({
    month,
    revenue: products.reduce((sum, p) => {
      const sales = Math.round(1 + rng() * 8)
      return sum + p.price * sales
    }, 0),
  }))
}

/* ─── tiny SVG line chart ─────────────────────────────────── */
function LineChart({ data, valueKey, color = 'var(--blue-bright)', fillColor = 'rgba(24,119,255,.10)' }) {
  const W = 560; const H = 160; const PAD = { t: 12, r: 12, b: 28, l: 44 }
  const vals = data.map((d) => d[valueKey])
  const min = Math.min(...vals)
  const max = Math.max(...vals)
  const range = max - min || 1

  const pts = data.map((d, i) => {
    const x = PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r)
    const y = PAD.t + (1 - (d[valueKey] - min) / range) * (H - PAD.t - PAD.b)
    return [x, y]
  })

  const linePath = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${x},${y}`).join(' ')
  const areaPath = `${linePath} L ${pts[pts.length - 1][0]},${H - PAD.b} L ${pts[0][0]},${H - PAD.b} Z`

  const yTicks = 4
  const yStep = range / yTicks

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="analytics-chart-svg" aria-hidden="true">
      {/* grid */}
      {Array.from({ length: yTicks + 1 }, (_, i) => {
        const val = min + i * yStep
        const y = PAD.t + (1 - (val - min) / range) * (H - PAD.t - PAD.b)
        return (
          <g key={i}>
            <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="var(--line)" strokeDasharray="3 3" />
            <text x={PAD.l - 6} y={y + 4} textAnchor="end" className="chart-label">
              {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : Math.round(val)}
            </text>
          </g>
        )
      })}
      {/* area fill */}
      <path d={areaPath} fill={fillColor} />
      {/* line */}
      <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      {/* dots */}
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.5" fill={color} stroke="var(--page)" strokeWidth="2" />
      ))}
      {/* x labels */}
      {data.map((d, i) => {
        const x = PAD.l + (i / (data.length - 1)) * (W - PAD.l - PAD.r)
        return (
          <text key={i} x={x} y={H - PAD.b + 16} textAnchor="middle" className="chart-label">
            {d.month}
          </text>
        )
      })}
    </svg>
  )
}

/* ─── tiny SVG bar chart ──────────────────────────────────── */
function BarChart({ data, valueKey, color = 'var(--blue)' }) {
  const W = 560; const H = 160; const PAD = { t: 12, r: 12, b: 28, l: 58 }
  const vals = data.map((d) => d[valueKey])
  const max = Math.max(...vals) || 1
  const barW = Math.floor((W - PAD.l - PAD.r) / data.length - 5)

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="analytics-chart-svg" aria-hidden="true">
      {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
        const y = PAD.t + (1 - t) * (H - PAD.t - PAD.b)
        const val = max * t
        return (
          <g key={i}>
            <line x1={PAD.l} y1={y} x2={W - PAD.r} y2={y} stroke="var(--line)" strokeDasharray="3 3" />
            <text x={PAD.l - 6} y={y + 4} textAnchor="end" className="chart-label">
              {val >= 1000 ? `$${(val / 1000).toFixed(0)}k` : `$${Math.round(val)}`}
            </text>
          </g>
        )
      })}
      {data.map((d, i) => {
        const slotW = (W - PAD.l - PAD.r) / data.length
        const x = PAD.l + i * slotW + (slotW - barW) / 2
        const barH = ((d[valueKey] / max) * (H - PAD.t - PAD.b))
        const y = PAD.t + (H - PAD.t - PAD.b) - barH
        return (
          <g key={i}>
            <rect x={x} y={y} width={barW} height={barH} rx="3" fill={color} opacity="0.82" />
            <text x={x + barW / 2} y={H - PAD.b + 16} textAnchor="middle" className="chart-label">
              {d.month}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/* ─── spider / radar chart for top-5 ─────────────────────── */
function RadarChart({ items }) {
  const N = items.length
  if (N < 3) return null
  const CX = 110; const CY = 110; const R = 85
  const maxVal = Math.max(...items.map((it) => it.score))

  const angles = items.map((_, i) => (Math.PI * 2 * i) / N - Math.PI / 2)

  function pt(i, ratio) {
    const r = R * ratio
    return [CX + r * Math.cos(angles[i]), CY + r * Math.sin(angles[i])]
  }

  const gridLevels = [0.25, 0.5, 0.75, 1]

  const polyPts = items.map((item, i) => pt(i, item.score / maxVal))
  const polyStr = polyPts.map(([x, y]) => `${x},${y}`).join(' ')

  return (
    <svg viewBox="0 0 220 220" className="analytics-radar-svg" aria-hidden="true">
      {/* grid rings */}
      {gridLevels.map((level, li) => {
        const rPts = items.map((_, i) => pt(i, level))
        return <polygon key={li} points={rPts.map(([x, y]) => `${x},${y}`).join(' ')} fill="none" stroke="var(--line)" strokeWidth="1" />
      })}
      {/* axes */}
      {items.map((_, i) => {
        const [x, y] = pt(i, 1)
        return <line key={i} x1={CX} y1={CY} x2={x} y2={y} stroke="var(--line)" strokeWidth="1" />
      })}
      {/* data */}
      <polygon points={polyStr} fill="rgba(24,119,255,.18)" stroke="var(--blue-bright)" strokeWidth="2" />
      {polyPts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.5" fill="var(--blue-bright)" stroke="var(--page)" strokeWidth="1.5" />
      ))}
      {/* labels */}
      {items.map((item, i) => {
        const [x, y] = pt(i, 1.22)
        return (
          <text key={i} x={x} y={y + 4} textAnchor="middle" className="chart-label-sm">
            {item.label.length > 10 ? `${item.label.slice(0, 9)}…` : item.label}
          </text>
        )
      })}
    </svg>
  )
}

/* ─── stat card ───────────────────────────────────────────── */
function StatCard({ icon: Icon, label, value, delta, color }) {
  return (
    <div className="an-stat-card">
      <div className="an-stat-icon" style={{ '--icon-color': color }}>
        <Icon size={18} />
      </div>
      <div>
        <p className="an-stat-label">{label}</p>
        <p className="an-stat-value">{value}</p>
        {delta !== undefined && (
          <p className="an-stat-delta" style={{ color: delta >= 0 ? 'var(--mint)' : '#ff7187' }}>
            {delta >= 0 ? '+' : ''}{delta}%
          </p>
        )}
      </div>
    </div>
  )
}

/* ─── main export ─────────────────────────────────────────── */
export default function AdminAnalytics({ products }) {
  const visitData = useMemo(() => buildVisitData(), [])

  const monthlyRevenue = useMemo(() => buildMonthlyRevenue(products), [products])

  // Top-5 by estimated revenue (price × simulated sales count)
  const top5 = useMemo(() => {
    const rng = seeded(13)
    return [...products]
      .map((p) => ({ ...p, sales: Math.round(5 + rng() * 30) }))
      .map((p) => ({ ...p, revenue: p.price * p.sales }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)
  }, [products])

  // Most purchased (by sales count)
  const topBought = useMemo(() => {
    const rng = seeded(99)
    return [...products]
      .map((p) => ({ ...p, sales: Math.round(5 + rng() * 50) }))
      .sort((a, b) => b.sales - a.sales)
      .slice(0, 6)
  }, [products])

  const totalVisits = visitData.reduce((s, d) => s + d.visits, 0)
  const totalRevenue = monthlyRevenue.reduce((s, d) => s + d.revenue, 0)
  const avgMonthly = Math.round(totalRevenue / 12)
  const bestMonth = [...monthlyRevenue].sort((a, b) => b.revenue - a.revenue)[0]

  const radarItems = top5.map((p) => ({
    label: p.title.split(' ')[0],
    score: p.revenue,
  }))

  if (!products.length) return null

  return (
    <section className="admin-analytics" aria-labelledby="analytics-heading">
      <div className="an-section-title">
        <span className="eyebrow">АНАЛИТИКА</span>
        <h2 id="analytics-heading">Статистика магазина</h2>
        <p>Данные демонстрационные — основаны на каталоге товаров</p>
      </div>

      {/* ── KPI cards ── */}
      <div className="an-kpi-row">
        <StatCard
          icon={TrendingUp}
          label="Посещений за год"
          value={totalVisits.toLocaleString('ru')}
          delta={+14}
          color="#1877ff"
        />
        <StatCard
          icon={ShoppingBag}
          label="Продано товаров"
          value={topBought.reduce((s, p) => s + p.sales, 0).toLocaleString('ru')}
          delta={+8}
          color="#21965b"
        />
        <StatCard
          icon={DollarSign}
          label="Общий доход"
          value={formatPrice(totalRevenue)}
          delta={+11}
          color="#e3af13"
        />
        <StatCard
          icon={Award}
          label="Лучший месяц"
          value={bestMonth.month}
          color="#d84352"
        />
      </div>

      {/* ── row 1: visits line chart + popular products ── */}
      <div className="an-grid-2">
        <div className="an-card">
          <div className="an-card-head">
            <div>
              <p className="an-card-eyebrow">ТРАФИК</p>
              <h3>Посещаемость сайта</h3>
            </div>
            <span className="an-badge">За 12 месяцев</span>
          </div>
          <div className="an-chart-meta">
            <span>Всего: <strong>{totalVisits.toLocaleString('ru')}</strong></span>
            <span>Среднее: <strong>{Math.round(totalVisits / 12).toLocaleString('ru')}/мес</strong></span>
          </div>
          <LineChart data={visitData} valueKey="visits" color="var(--blue-bright)" fillColor="rgba(24,119,255,.08)" />
        </div>

        <div className="an-card">
          <div className="an-card-head">
            <div>
              <p className="an-card-eyebrow">ПОПУЛЯРНЫЕ</p>
              <h3>Самые покупаемые товары</h3>
            </div>
          </div>
          <ol className="an-rank-list">
            {topBought.map((p, i) => (
              <li key={p.key} className="an-rank-item">
                <span className="an-rank-num">{String(i + 1).padStart(2, '0')}</span>
                <img src={p.thumbnail} alt="" />
                <div className="an-rank-info">
                  <strong>{p.title}</strong>
                  <span>{p.category}</span>
                </div>
                <div className="an-rank-bar-wrap">
                  <div className="an-rank-bar" style={{ '--pct': `${(p.sales / topBought[0].sales) * 100}%` }} />
                </div>
                <span className="an-rank-count">{p.sales} шт.</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      {/* ── row 2: monthly revenue bar chart + radar ── */}
      <div className="an-grid-2">
        <div className="an-card">
          <div className="an-card-head">
            <div>
              <p className="an-card-eyebrow">ДОХОДЫ</p>
              <h3>Заработок по месяцам</h3>
            </div>
            <span className="an-badge">Текущий год</span>
          </div>
          <div className="an-chart-meta">
            <span>Итого: <strong>{formatPrice(totalRevenue)}</strong></span>
            <span>Среднее: <strong>{formatPrice(avgMonthly)}/мес</strong></span>
          </div>
          <BarChart data={monthlyRevenue} valueKey="revenue" color="var(--blue)" />
        </div>

        <div className="an-card">
          <div className="an-card-head">
            <div>
              <p className="an-card-eyebrow">ТОП-5</p>
              <h3>Топ-5 по доходу</h3>
            </div>
          </div>
          <div className="an-top5-layout">
            <RadarChart items={radarItems} />
            <ol className="an-top5-list">
              {top5.map((p, i) => (
                <li key={p.key} className="an-top5-item">
                  <span className="an-top5-rank" style={{ '--rank-color': ['#f7b930','#a8b2c0','#cd7f32','var(--blue-bright)','var(--mint)'][i] }}>
                    {i + 1}
                  </span>
                  <div className="an-top5-info">
                    <strong>{p.title}</strong>
                    <span>{formatPrice(p.revenue)}</span>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </section>
  )
}
