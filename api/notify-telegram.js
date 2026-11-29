/**
 * Vercel Serverless Function: POST /api/notify-telegram
 * Отправляет уведомление о новом заказе в Telegram.
 *
 * Body: { orderId, userName, items, total, userId }
 */

export default async function handler(req, res) {
  // Только POST
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const token = process.env.TELEGRAM_TOKEN
  const chatId = process.env.TELEGRAM_CHAT_ID

  if (!token || !chatId) {
    console.error('TELEGRAM_TOKEN or TELEGRAM_CHAT_ID is not set')
    return res.status(500).json({ error: 'Telegram credentials not configured' })
  }

  const { orderId, userName, items = [], total, userId, address, phone } = req.body || {}

  if (!orderId || !total) {
    return res.status(400).json({ error: 'Missing required fields: orderId, total' })
  }

  // Формируем текст сообщения
  const itemLines = items
    .map((item) => `  • ${item.title} × ${item.quantity} — $${Number(item.price).toFixed(2)}`)
    .join('\n')

  const text = [
    `🛒 <b>Новый заказ #${orderId.slice(0, 8)}</b>`,
    ``,
    `👤 <b>Покупатель:</b> ${escapeHtml(userName || 'Гость')}`,
    userId && userId !== 'guest' ? `🆔 <b>ID:</b> <code>${escapeHtml(userId)}</code>` : null,
    phone ? `📞 <b>Телефон:</b> ${escapeHtml(phone)}` : null,
    address ? `📍 <b>Адрес:</b> ${escapeHtml(address)}` : null,
    ``,
    `📦 <b>Товары:</b>`,
    itemLines || '  (нет данных)',
    ``,
    `💰 <b>Итого:</b> $${Number(total).toFixed(2)}`,
    ``,
    `🕐 ${new Date().toLocaleString('ru-RU', { timeZone: 'Asia/Bishkek' })}`,
  ]
    .filter((line) => line !== null)
    .join('\n')

  try {
    const response = await fetch(
      `https://api.telegram.org/bot${token}/sendMessage`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: chatId,
          text,
          parse_mode: 'HTML',
        }),
      },
    )

    const data = await response.json()

    if (!data.ok) {
      console.error('Telegram API error:', data)
      return res.status(502).json({ error: 'Telegram API error', details: data.description })
    }

    return res.status(200).json({ ok: true })
  } catch (err) {
    console.error('Failed to send Telegram notification:', err)
    return res.status(500).json({ error: 'Internal server error' })
  }
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}
