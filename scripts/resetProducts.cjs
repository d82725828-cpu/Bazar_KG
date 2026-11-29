/**
 * Удаляет и заново создаёт набор товаров в Firestore.
 */
'use strict'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const fs    = require('fs')
const https = require('https')
const path  = require('path')

const { initializeApp, cert, getApps } = require('firebase-admin/app')
const { getFirestore, FieldValue }      = require('firebase-admin/firestore')

// ── Load .env ────────────────────────────────────────────────────────────────
function loadEnv() {
  const env = {}
  for (const line of fs.readFileSync(path.join(__dirname, '..', '.env'), 'utf8').split('\n')) {
    const t = line.trim()
    if (!t || t.startsWith('#')) continue
    const eq = t.indexOf('=')
    if (eq < 1) continue
    env[t.slice(0, eq).trim()] = t.slice(eq + 1).trim()
  }
  return env
}

function httpsGet(url) {
  return new Promise((resolve, reject) => {
    https.get(url, { rejectUnauthorized: false }, (res) => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => { try { resolve(JSON.parse(data)) } catch (e) { reject(e) } })
    }).on('error', reject)
  })
}

function slugify(str) {
  return String(str || 'product').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// ── Data pools ────────────────────────────────────────────────────────────────
const CATEGORIES = [
  'toys', 'candy', 'games', 'stationery', 'sports', 'music',
  'books', 'art', 'party', 'pets', 'garden', 'kitchen',
  'travel', 'fashion', 'electronics', 'wellness',
]

const BRANDS = [
  'HappyMart', 'JoyZone', 'SunnyBrand', 'BubbleCo', 'SmileCraft',
  'FunFactory', 'GleefulGoods', 'CheerBox', 'BlissBrand', 'SparkJoy',
  'RainbowShop', 'CloudNine', 'LuckyCharm', 'MagicMakers', 'GoldenFun',
  'PlayfulPals', 'TwinkleToys', 'ZippyZone', 'BreezyBuy', 'FizzPop',
]

const ADJECTIVES = [
  'Радостный', 'Солнечный', 'Яркий', 'Весёлый', 'Чудесный', 'Волшебный',
  'Блестящий', 'Пушистый', 'Сверкающий', 'Ароматный', 'Лёгкий', 'Игривый',
  'Уютный', 'Мечтательный', 'Бодрый', 'Радужный', 'Шипучий', 'Нежный',
  'Звёздный', 'Космический', 'Хрустящий', 'Сладкий', 'Золотой', 'Серебряный',
  'Искрящийся', 'Цветочный', 'Морской', 'Лесной', 'Горный', 'Тропический',
  'Бархатный', 'Жемчужный', 'Феерический', 'Сочный', 'Бирюзовый',
]

const NOUNS = {
  toys:        ['Конструктор','Мягкая игрушка','Пазл','Юла','Кубики','Робот','Машинка','Кукла','Слайм','Спиннер','Антистресс','Лего-набор'],
  candy:       ['Мармелад','Леденец','Шоколад','Зефир','Карамель','Трюфель','Пастила','Вафля','Печенье','Батончик','Драже','Жвачка'],
  games:       ['Карточная игра','Шахматы','Домино','Монополия','Дженга','Твистер','Уно','Мафия','Скраббл','Головоломка','Кубик Рубика','Лото'],
  stationery:  ['Блокнот','Ручка','Маркер','Карандаш','Скетчбук','Планер','Стикеры','Тетрадь','Закладки','Штамп','Скрепки','Пенал'],
  sports:      ['Мяч','Ракетка','Скакалка','Фрисби','Самокат','Роликовые коньки','Йога-коврик','Гантели','Обруч','Скейтборд','Кикборд','Эспандер'],
  music:       ['Укулеле','Тамбурин','Окарина','Ксилофон','Губная гармошка','Маракасы','Флейта','Колокольчик','Барабан','Калимба','Треугольник','Кастаньеты'],
  books:       ['Комикс','Роман','Детская книга','Кулинарная книга','Энциклопедия','Сборник стихов','Фотоальбом','Дневник','Раскраска','Книга-игра','Журнал','Путеводитель'],
  art:         ['Акварель','Гуашь','Холст','Мольберт','Набор кистей','Пластилин','Глина','Витраж','Скульптура','Граттаж','Эпоксидная смола','Аппликация'],
  party:       ['Гирлянда','Шарики','Конфетти','Маска','Колпак','Хлопушка','Фотобутафория','Фонарик','Серпантин','Баннер','Тиара','Свечи для торта'],
  pets:        ['Игрушка для кошки','Косточка для собаки','Лежанка','Поводок','Ошейник','Миска','Когтеточка','Туннель для кошки','Лакомство','Аквариум-мини','Поилка','Переноска'],
  garden:      ['Семена цветов','Горшок','Лейка','Кормушка для птиц','Ветряк','Фонарь','Гамак','Вазон','Грунт-набор','Секатор','Совок','Грабли'],
  kitchen:     ['Кружка','Термос','Ланч-бокс','Доска для нарезки','Форма для выпечки','Венчик','Фартук','Таймер','Магниты','Ситечко','Шейкер','Тёрка'],
  travel:      ['Рюкзак','Чемодан','Дорожная подушка','Органайзер','Фляжка','Зонт','Кошелёк','Пояс для документов','Беруши','Маска для сна','Сумка-холодильник','Замок для багажа'],
  fashion:     ['Шарф','Шляпа','Браслет','Значок','Заколка','Носки с принтом','Фуражка','Перчатки','Солнечные очки','Брошь','Резинки для волос','Подвеска'],
  electronics: ['Наушники','Портативная колонка','Power bank','LED-лента','Умный ночник','Вебкамера','USB-хаб','Геймпад','Умные часы','Мышь','Клавиатура','Подставка для телефона'],
  wellness:    ['Ароматическая свеча','Эфирное масло','Маска для сна','Массажёр','Бомбочка для ванны','Соль для ванны','Антистресс-игрушка','Кинетический песок','Роллер для лица','Диффузор','Чайный набор','Скраб'],
}

const DESCRIPTIONS = [
  'Принесёт море радости и улыбок всей семье!',
  'Идеальный подарок для поднятия настроения в любой день.',
  'Заряжает позитивом с первой секунды использования.',
  'Создан, чтобы делать каждый день чуть ярче и веселее.',
  'Качество, которое приятно удивит даже самых взыскательных покупателей.',
  'Бестселлер сезона — покупатели в восторге!',
  'Уникальный дизайн, который невозможно не полюбить.',
  'Отличное соотношение цены и качества.',
  'Сделает ваш день незабываемым — гарантировано!',
  'Поднимет настроение даже в самый хмурый день.',
  'Лёгкий, яркий, позитивный — как летний ветерок.',
  'Эксклюзивная новинка, которую вы давно ждали.',
  'Прекрасный способ порадовать себя или близких.',
  'Разноцветный, задорный, незаменимый в любой компании.',
  'Откройте для себя мир маленьких радостей вместе с нами.',
  'Восторг гарантирован с первого взгляда!',
  'Сотни довольных покупателей не могут ошибаться.',
  'Продуманный до мелочей, но при этом весёлый и доступный.',
  'Станет любимым сразу после распаковки.',
  'Дарит радость каждый раз, когда берёшь в руки.',
]

const IMG_SEEDS = ['happy','bright','colorful','joy','fun','sunny','smile','party','play','gift','spring','rainbow','cozy','nature','urban']

function si(seed, max) {
  return ((seed * 1664525 + 1013904223) & 0x7fffffff) % max
}

function buildProduct(index) {
  const s = index * 37 + 13
  const cat   = CATEGORIES[si(s,       CATEGORIES.length)]
  const pool  = NOUNS[cat] || NOUNS.toys
  const noun  = pool[si(s * 3,         pool.length)]
  const adj   = ADJECTIVES[si(s * 7,   ADJECTIVES.length)]
  const brand = BRANDS[si(s * 11,      BRANDS.length)]
  const desc  = DESCRIPTIONS[si(s * 17, DESCRIPTIONS.length)]
  const kw    = IMG_SEEDS[si(s * 19,   IMG_SEEDS.length)]
  const imgId = si(s * 23, 9000) + 1000
  const price = Math.round((si(s * 29, 1950) / 10 + 5) * 100) / 100
  const rating = Math.min((si(s * 31, 16) + 35) / 10, 5)

  return {
    title:       `${adj} ${noun} №${index + 1}`,
    description: desc,
    category:    cat,
    brand,
    price,
    rating,
    thumbnail:   `https://picsum.photos/seed/${kw}${imgId}/400/400`,
  }
}

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const env = loadEnv()
  const saPath = env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (!saPath) { console.error('❌ FIREBASE_SERVICE_ACCOUNT_PATH not set in .env'); process.exit(1) }

  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'))
  if (!getApps().length) initializeApp({ credential: cert(sa) })
  const db = getFirestore()
  db.settings({ preferRest: true })

  // ── Step 1: Delete all existing products ──────────────────────────────────
  console.log('🗑️  Deleting all existing products...')
  let deleted = 0
  while (true) {
    const snap = await db.collection('products').limit(400).get()
    if (snap.empty) break
    const batch = db.batch()
    snap.docs.forEach(d => batch.delete(d.ref))
    await batch.commit()
    deleted += snap.docs.length
    process.stdout.write(`\r   Deleted: ${deleted}   `)
  }
  console.log(`\n   ✅ Deleted ${deleted} old products.\n`)

  // ── Step 2: Build 500 happy products ──────────────────────────────────────
  console.log('🎨 Generating 500 happy products...')
  const TARGET = 500
  const products = []
  const seen = new Set()

  for (let i = 0; products.length < TARGET; i++) {
    const p = buildProduct(i)
    const key = p.title.toLowerCase()
    if (!seen.has(key)) { seen.add(key); products.push(p) }
    if (i > TARGET * 5) break
  }

  // ── Step 3: Write to Firestore ────────────────────────────────────────────
  console.log(`📦 Writing ${products.length} products to Firestore...\n`)
  let done = 0
  const BATCH_SIZE = 400

  for (let i = 0; i < products.length; i += BATCH_SIZE) {
    const batch = db.batch()
    for (const p of products.slice(i, i + BATCH_SIZE)) {
      const ref = db.collection('products').doc()
      const id  = ref.id
      batch.set(ref, {
        id,
        key:         `${id}-${slugify(p.title)}`,
        title:       p.title,
        description: p.description,
        category:    p.category,
        brand:       p.brand,
        price:       p.price,
        rating:      p.rating,
        thumbnail:   p.thumbnail,
        createdAt:   FieldValue.serverTimestamp(),
      })
      done++
    }
    await batch.commit()
    process.stdout.write(`\r✅ Written: ${done} / ${products.length}   `)
  }

  console.log(`\n\n🎉 Done! ${done} happy products in Firestore.\n`)
}

main().catch(e => { console.error('\n❌', e.stack || e.message); process.exitCode = 1 })
