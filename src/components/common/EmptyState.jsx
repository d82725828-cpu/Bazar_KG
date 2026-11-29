/**
 * Отображает состояние отсутствия данных в списке.
 */
export default function EmptyState({ title, action, onAction, icon: Icon }) {
  return (
    <div className="account-empty">
      <span className="empty-icon"><Icon size={22} /></span>
      <h2>{title}</h2>
      <button className="button button-primary" onClick={onAction}>{action}</button>
    </div>
  )
}