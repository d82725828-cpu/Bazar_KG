/**
 * Настраивает сборку Vite и локальные заглушки API.
 */
import https from 'node:https'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import translateProductsHandler from './api/translate-products.js'

// Встроенный Vite-плагин, эмулирующий Vercel serverless функции в dev-режиме.
// На проде (Vercel) обработку берёт на себя api/notify-telegram.js напрямую.
function localApiPlugin() {
  return {
    name: 'local-api',
    configureServer(server) {
      server.middlewares.use('/api/notify-telegram', async (req, res) => {
        const reply = (status, data) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(data))
        }

        try {
          if (req.method !== 'POST') {
            return reply(405, { error: 'Method not allowed' })
          }

          const token = process.env.TELEGRAM_TOKEN
          const chatId = process.env.TELEGRAM_CHAT_ID

          if (!token || !chatId) {
            console.error('[notify-telegram] TELEGRAM_TOKEN or TELEGRAM_CHAT_ID not set in .env')
            return reply(500, { error: 'Telegram credentials not configured' })
          }

          // Читаем тело запроса
          const body = await new Promise((resolve, reject) => {
            const chunks = []
            req.on('data', (chunk) => chunks.push(chunk))
            req.on('end', () => resolve(Buffer.concat(chunks).toString()))
            req.on('error', reject)
          })

          let payload
          try {
            payload = JSON.parse(body)
          } catch {
            return reply(400, { error: 'Invalid JSON' })
          }

          const { orderId, userName, items = [], total, userId, address, phone } = payload

          if (!orderId || total == null) {
            return reply(400, { error: 'Missing required fields: orderId, total' })
          }

          const escapeHtml = (str) =>
            String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

          const itemLines = items
            .map((item) => `  • ${item.title} × ${item.quantity} — $${Number(item.price).toFixed(2)}`)
            .join('\n')

          const text = [
            `🛒 <b>Новый заказ #${orderId.slice(0, 8)}</b>`,
            ``,
            `👤 <b>Покупатель:</b> ${escapeHtml(userName || 'Гость')}`,
            userId && userId !== 'guest'
              ? `🆔 <b>ID:</b> <code>${escapeHtml(userId)}</code>`
              : null,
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

          // Используем нативный https.request вместо fetch чтобы передать rejectUnauthorized
          // (обходим SSL-ошибку с локальными CA / корпоративным прокси)
          const tgBody = JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML' })
          const data = await new Promise((resolve, reject) => {
            const tgReq = https.request(
              {
                hostname: 'api.telegram.org',
                path: `/bot${token}/sendMessage`,
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'Content-Length': Buffer.byteLength(tgBody),
                },
                rejectUnauthorized: false,
              },
              (tgResponse) => {
                const chunks = []
                tgResponse.on('data', (c) => chunks.push(c))
                tgResponse.on('end', () => {
                  try { resolve(JSON.parse(Buffer.concat(chunks).toString())) }
                  catch { reject(new Error('Invalid JSON from Telegram')) }
                })
              },
            )
            tgReq.on('error', reject)
            tgReq.write(tgBody)
            tgReq.end()
          })

          if (!data.ok) {
            console.error('[notify-telegram] Telegram API error:', data.description)
            return reply(502, { error: 'Telegram API error', details: data.description })
          }

          return reply(200, { ok: true })
        } catch (err) {
          console.error('[notify-telegram] Unhandled error:', err)
          return reply(500, { error: 'Internal server error', details: err.message })
        }
      })

      server.middlewares.use('/api/translate-products', async (req, res) => {
        const reply = (status, data) => {
          res.writeHead(status, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(data))
        }

        try {
          const body = await new Promise((resolve, reject) => {
            const chunks = []
            req.on('data', (chunk) => chunks.push(chunk))
            req.on('end', () => resolve(Buffer.concat(chunks).toString()))
            req.on('error', reject)
          })
          try {
            req.body = body ? JSON.parse(body) : {}
          } catch {
            return reply(400, { error: 'Invalid JSON' })
          }

          const response = {
            statusCode: 200,
            status(code) {
              this.statusCode = code
              return this
            },
            json(data) {
              reply(this.statusCode, data)
              return this
            },
          }
          await translateProductsHandler(req, response)
        } catch (error) {
          console.error('[translate-products] Local API error:', error)
          return reply(500, { error: 'Internal server error' })
        }
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  // Загружаем .env в process.env чтобы плагин мог их читать
  const env = loadEnv(mode, process.cwd(), '')
  process.env.TELEGRAM_TOKEN = env.TELEGRAM_TOKEN
  process.env.TELEGRAM_CHAT_ID = env.TELEGRAM_CHAT_ID
  for (const key of ['GOOGLE_TRANSLATE_API_KEY', 'FIREBASE_SERVICE_ACCOUNT_JSON', 'VITE_FIREBASE_PROJECT_ID']) {
    if (env[key]) process.env[key] = env[key]
  }

  return {
    plugins: [react(), localApiPlugin()],
  }
})
