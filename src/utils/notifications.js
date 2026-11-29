/**
 * Содержит функции создания пользовательских уведомлений.
 */
export function showPurchaseMessage() {
  window.dispatchEvent(new Event('bazarkg-purchase-added'))
}

export function showOrderMessage() {
  window.dispatchEvent(new Event('bazarkg-order-placed'))
}