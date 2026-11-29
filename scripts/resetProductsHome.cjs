/**
 * Сбрасывает товары главной витрины и создаёт новый набор.
 */
'use strict'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const fs    = require('fs')
const path  = require('path')
const https = require('https')

const { initializeApp, cert, getApps } = require('firebase-admin/app')
const { getFirestore, FieldValue }      = require('firebase-admin/firestore')

// ── .env loader ───────────────────────────────────────────────────────────────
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

function slugify(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

// ── Stable image pools per keyword ───────────────────────────────────────────
// Using picsum.photos with fixed IDs for reliable loading
const IMG_POOL = {
  'frying pan':              ['https://images.unsplash.com/photo-1575821050532-7ca5d868b12f?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556909114-4b3c38d3c97b?w=400&h=400&fit=crop'],
  'cooking pot stainless':   ['https://images.unsplash.com/photo-1594226801341-41427b4e5c22?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1585515320310-259814833e62?w=400&h=400&fit=crop'],
  'wooden cutting board':    ['https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=400&h=400&fit=crop'],
  'kitchen knife set':       ['https://images.unsplash.com/photo-1566454817-90cce6f2ec51?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400&h=400&fit=crop'],
  'electric glass kettle':   ['https://images.unsplash.com/photo-1556909172-54557c7e4fb7?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=400&h=400&fit=crop'],
  'immersion blender kitchen':['https://images.unsplash.com/photo-1571748982800-fa51082c2224?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1595515106969-1ce29566ff1c?w=400&h=400&fit=crop'],
  'measuring cups kitchen':  ['https://images.unsplash.com/photo-1556909045-6f2b3c1b0e6c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400&h=400&fit=crop'],
  'box grater kitchen':      ['https://images.unsplash.com/photo-1565299507177-b0ac66763828?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=400&h=400&fit=crop'],
  'silicone baking mold':    ['https://images.unsplash.com/photo-1549931319-a545dcf3bc7c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&h=400&fit=crop'],
  'electric coffee grinder': ['https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&h=400&fit=crop'],
  'colander stainless kitchen':['https://images.unsplash.com/photo-1556909190-8cabb783a639?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=400&h=400&fit=crop'],
  'silicone spatula cooking': ['https://images.unsplash.com/photo-1556909211-36987daf7b4d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1590779033100-9f60a05a013d?w=400&h=400&fit=crop'],
  'wooden rolling pin baking':['https://images.unsplash.com/photo-1574781330855-d0db8cc6a79c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1602253057119-44d745d9b860?w=400&h=400&fit=crop'],
  'digital kitchen scale':   ['https://images.unsplash.com/photo-1587075558500-bb2c398b3b0d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&h=400&fit=crop'],
  'can opener kitchen tool':  ['https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1461354464878-ad92f492a5a0?w=400&h=400&fit=crop'],
  'food storage container':  ['https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1574484284002-952d92a03a05?w=400&h=400&fit=crop'],
  'porcelain cup saucer coffee':['https://images.unsplash.com/photo-1509042239860-f550ce710b93?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1497935586351-b67a49e012bf?w=400&h=400&fit=crop'],
  'saute pan lid cooking':   ['https://images.unsplash.com/photo-1575821050532-7ca5d868b12f?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1547592166-23ac45744acd?w=400&h=400&fit=crop'],
  'bottle opener kitchen tool':['https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1558961363-fa8fdf82db35?w=400&h=400&fit=crop'],
  'baking sheet oven tray':  ['https://images.unsplash.com/photo-1549931319-a545dcf3bc7c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1571115177098-24ec42ed204d?w=400&h=400&fit=crop'],
  // food
  'ground coffee arabica':   ['https://images.unsplash.com/photo-1447933601403-0c6688de566e?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=400&fit=crop'],
  'green tea loose leaf':    ['https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=400&h=400&fit=crop'],
  'olive oil bottle':        ['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1528825871115-3581a5387919?w=400&h=400&fit=crop'],
  'honey jar natural':       ['https://images.unsplash.com/photo-1558642452-9d2a7deb7f62?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400&h=400&fit=crop'],
  'spaghetti pasta dry':     ['https://images.unsplash.com/photo-1551462147-37885acc36f1?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1473093295043-cdd812d0e601?w=400&h=400&fit=crop'],
  'white rice grains':       ['https://images.unsplash.com/photo-1536304929831-ee1ca9d44906?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&h=400&fit=crop'],
  'buckwheat groats bowl':   ['https://images.unsplash.com/photo-1478145046317-39f10e56b5e9?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=400&h=400&fit=crop'],
  'tomato paste jar':        ['https://images.unsplash.com/photo-1546548970-71785318a17b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1561136594-7f68439f909a?w=400&h=400&fit=crop'],
  'sea salt coarse':         ['https://images.unsplash.com/photo-1518110925495-5fe2fda0442c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556909172-54557c7e4fb7?w=400&h=400&fit=crop'],
  'sugar cubes white':       ['https://images.unsplash.com/photo-1550411294-e492b4c87866?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=400&h=400&fit=crop'],
  'wheat flour bag baking':  ['https://images.unsplash.com/photo-1574484284002-952d92a03a05?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop'],
  'butter block dairy':      ['https://images.unsplash.com/photo-1589985270826-4b7bb135bc9d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1550583724-b2692b85b150?w=400&h=400&fit=crop'],
  'apple cider vinegar bottle':['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1586201375761-83865001e31c?w=400&h=400&fit=crop'],
  'red lentils legumes':     ['https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1604908177453-7462950a6a3b?w=400&h=400&fit=crop'],
  'canned tomatoes tin':     ['https://images.unsplash.com/photo-1546548970-71785318a17b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1561136594-7f68439f909a?w=400&h=400&fit=crop'],
  'coconut milk can asian':  ['https://images.unsplash.com/photo-1540189549336-e6e99c3679fe?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1565557623262-b51c2513a641?w=400&h=400&fit=crop'],
  'soy sauce bottle japanese':['https://images.unsplash.com/photo-1534482421-64566f976cfa?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1547592180-85f173990554?w=400&h=400&fit=crop'],
  'oatmeal oats breakfast':  ['https://images.unsplash.com/photo-1517093157656-b9eccef91cb1?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1505253758473-96b7015fcd40?w=400&h=400&fit=crop'],
  'sesame seeds white':      ['https://images.unsplash.com/photo-1556909190-8cabb783a639?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1478145046317-39f10e56b5e9?w=400&h=400&fit=crop'],
  'spices blend herbs cooking':['https://images.unsplash.com/photo-1506368249639-73a05d6f6488?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1532336414038-cf19250c5757?w=400&h=400&fit=crop'],
  // cleaning
  'dish soap liquid bottle': ['https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop'],
  'cleaning spray bottle household':['https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop'],
  'laundry detergent powder box':['https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?w=400&h=400&fit=crop'],
  'fabric softener bottle laundry':['https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?w=400&h=400&fit=crop'],
  'dishwasher tablets pods': ['https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop'],
  'drain cleaner gel bottle':['https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop'],
  'kitchen sponge cleaning': ['https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1558971374-82887afee6c3?w=400&h=400&fit=crop'],
  'spin mop bucket cleaning floor':['https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop'],
  'trash bags garbage black':['https://images.unsplash.com/photo-1530587191325-3db32d826c18?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1596567963945-de65e8e77ae2?w=400&h=400&fit=crop'],
  'toilet cleaner gel bathroom':['https://images.unsplash.com/photo-1600585152220-90363fe7e115?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop'],
  // bathroom
  'shampoo bottle hair':     ['https://images.unsplash.com/photo-1517256064527-09c73fc73e38?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=400&h=400&fit=crop'],
  'shower gel bottle mint':  ['https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop'],
  'toothbrush dental':       ['https://images.unsplash.com/photo-1559591935-c1d08b29a9ff?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1607613009820-a29f7bb81c04?w=400&h=400&fit=crop'],
  'toothpaste tube dental':  ['https://images.unsplash.com/photo-1559591935-c1d08b29a9ff?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1607613009820-a29f7bb81c04?w=400&h=400&fit=crop'],
  'hand cream moisturizer tube':['https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop'],
  'deodorant roll-on men':   ['https://images.unsplash.com/photo-1587017539504-67cfbddac569?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?w=400&h=400&fit=crop'],
  'razor shaving men':       ['https://images.unsplash.com/photo-1621607505693-5d735a2a2963?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=400&h=400&fit=crop'],
  'hair brush comb detangle':['https://images.unsplash.com/photo-1587017539504-67cfbddac569?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1522337360788-8b13dee7a37e?w=400&h=400&fit=crop'],
  'bath towel cotton fluffy':['https://images.unsplash.com/photo-1563453392212-326f5e854473?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1600585152220-90363fe7e115?w=400&h=400&fit=crop'],
  'liquid soap pump bottle': ['https://images.unsplash.com/photo-1599305445671-ac291c95aaa9?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1585771724684-38269d6639fd?w=400&h=400&fit=crop'],
  // home
  'decorative pillow cushion':['https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1506439773649-6e0eb8cfb237?w=400&h=400&fit=crop'],
  'fleece blanket cozy':     ['https://images.unsplash.com/photo-1560185893-a55cbc8c57e8?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=400&fit=crop'],
  'desk organizer bamboo storage':['https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&h=400&fit=crop'],
  'led desk lamp usb light': ['https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1513506003901-1e6a35a29e08?w=400&h=400&fit=crop'],
  'clothes rack metal floor':['https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556905055-8f358a7a47b2?w=400&h=400&fit=crop'],
  'laundry basket wicker':   ['https://images.unsplash.com/photo-1582735689369-4fe89db7114c?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1604335399105-a0c585fd81a1?w=400&h=400&fit=crop'],
  'wall mirror wooden frame bedroom':['https://images.unsplash.com/photo-1513694203232-719a280e022f?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1555041469-a586c61ea9bc?w=400&h=400&fit=crop'],
  'reed diffuser aromatherapy home':['https://images.unsplash.com/photo-1604654894610-df63bc536371?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1602532305019-3dbbd482dae9?w=400&h=400&fit=crop'],
  'plant pot stand indoor':  ['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1463936575829-25148e1db1b8?w=400&h=400&fit=crop'],
  'cable organizer desk cord management':['https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1547082299-de196ea013d6?w=400&h=400&fit=crop'],
  // babies
  'baby porridge oatmeal':   ['https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=400&h=400&fit=crop'],
  'baby diapers nappies':    ['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=400&h=400&fit=crop'],
  'baby bottle feeding glass':['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=400&h=400&fit=crop'],
  'diaper rash cream baby':  ['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556228578-8c89e6adf883?w=400&h=400&fit=crop'],
  'baby teether silicone':   ['https://images.unsplash.com/photo-1515488042361-ee00e0ddd4e4?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1522771739844-6a9f6d5f14af?w=400&h=400&fit=crop'],
  // garden
  'garden gloves work':      ['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1599940824399-b87987ceb72a?w=400&h=400&fit=crop'],
  'watering can garden':     ['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1463936575829-25148e1db1b8?w=400&h=400&fit=crop'],
  'potting soil mix plants': ['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1501004318641-b39e6451bec6?w=400&h=400&fit=crop'],
  'dill seeds garden herbs': ['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1466637574441-749b8f19452f?w=400&h=400&fit=crop'],
  'liquid fertilizer tomato plants':['https://images.unsplash.com/photo-1416879595882-3373a0480b5b?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1463936575829-25148e1db1b8?w=400&h=400&fit=crop'],
  // pets
  'cat food dry salmon':     ['https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1533743983669-94fa5c4338ec?w=400&h=400&fit=crop'],
  'dog food wet tin beef':   ['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1453227588063-bb302b62f50b?w=400&h=400&fit=crop'],
  'cat litter clumping':     ['https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1533743983669-94fa5c4338ec?w=400&h=400&fit=crop'],
  'dog leash nylon':         ['https://images.unsplash.com/photo-1587300003388-59208cc962cb?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1453227588063-bb302b62f50b?w=400&h=400&fit=crop'],
  'cat bowl double stainless':['https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1533743983669-94fa5c4338ec?w=400&h=400&fit=crop'],
  // stationery
  'ballpoint pen blue writing':['https://images.unsplash.com/photo-1455390582262-044cdead277a?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=400&h=400&fit=crop'],
  'notebook lined school':   ['https://images.unsplash.com/photo-1531346878377-a5be20888e57?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1471107340929-a87cd0f5b5f3?w=400&h=400&fit=crop'],
  'colored markers felt pens set':['https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1456735190827-d1262f71b8a3?w=400&h=400&fit=crop'],
  'stapler office desk':     ['https://images.unsplash.com/photo-1586023492125-27b2c045efd7?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=400&h=400&fit=crop'],
  'glue stick stationery':   ['https://images.unsplash.com/photo-1513542789411-b6a5d4f31634?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1456735190827-d1262f71b8a3?w=400&h=400&fit=crop'],
  // extra kitchen
  'kitchen timer mechanical':['https://images.unsplash.com/photo-1587075558500-bb2c398b3b0d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop'],
  'paring knife vegetable':  ['https://images.unsplash.com/photo-1566454817-90cce6f2ec51?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400&h=400&fit=crop'],
  'wooden spoon cooking stirring':['https://images.unsplash.com/photo-1556909212-d5b604d0c90d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1590779033100-9f60a05a013d?w=400&h=400&fit=crop'],
  'thermos flask vacuum insulated':['https://images.unsplash.com/photo-1517668808822-9ebb02f2a0e6?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?w=400&h=400&fit=crop'],
  'acacia wood serving board':['https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1565299585323-38d6b0865b47?w=400&h=400&fit=crop'],
  'wire whisk kitchen':      ['https://images.unsplash.com/photo-1556909190-8cabb783a639?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1590779033100-9f60a05a013d?w=400&h=400&fit=crop'],
  'kitchen scissors shears': ['https://images.unsplash.com/photo-1566454817-90cce6f2ec51?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1612929633738-8fe44f7ec841?w=400&h=400&fit=crop'],
  'garlic press crusher':    ['https://images.unsplash.com/photo-1556909212-d5b604d0c90d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1590779033100-9f60a05a013d?w=400&h=400&fit=crop'],
  'glass lid pot pan':       ['https://images.unsplash.com/photo-1594226801341-41427b4e5c22?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1585515320310-259814833e62?w=400&h=400&fit=crop'],
  'paper towel holder wall kitchen':['https://images.unsplash.com/photo-1556909095-f39c5e81c2c6?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1600585152220-90363fe7e115?w=400&h=400&fit=crop'],
  // extra food
  'coconut sugar brown organic':['https://images.unsplash.com/photo-1550411294-e492b4c87866?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=400&h=400&fit=crop'],
  'peanut butter jar natural':['https://images.unsplash.com/photo-1558618047-3c8c76ca7d13?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=400&h=400&fit=crop'],
  'chickpeas dry legumes':   ['https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1604908177453-7462950a6a3b?w=400&h=400&fit=crop'],
  'paprika powder spice red':['https://images.unsplash.com/photo-1506368249639-73a05d6f6488?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1532336414038-cf19250c5757?w=400&h=400&fit=crop'],
  'cornstarch powder baking':['https://images.unsplash.com/photo-1574484284002-952d92a03a05?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1558618666-fcd25c85cd64?w=400&h=400&fit=crop'],
  'raisins dried fruit natural':['https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=400&h=400&fit=crop'],
  'corn tin canned vegetables':['https://images.unsplash.com/photo-1553361371-9b22f78e8b1d?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1546548970-71785318a17b?w=400&h=400&fit=crop'],
  'black tea bags box english':['https://images.unsplash.com/photo-1564890369478-c89ca6d9cde9?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1556679343-c7306c1976bc?w=400&h=400&fit=crop'],
  'sunflower oil bottle cooking':['https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1528825871115-3581a5387919?w=400&h=400&fit=crop'],
  'muesli granola breakfast nuts':['https://images.unsplash.com/photo-1517093157656-b9eccef91cb1?w=400&h=400&fit=crop','https://images.unsplash.com/photo-1490645935967-10de6ba17061?w=400&h=400&fit=crop'],
}

function getImg(kw, idx) {
  const pool = IMG_POOL[kw]
  if (pool && pool.length) return pool[idx % pool.length]
  // fallback — category-based Picsum
  return `https://picsum.photos/seed/${encodeURIComponent(kw).slice(0,20)}${idx}/400/400`
}

// ── Product catalogue — 500 real household items ──────────────────────────────
// Each item: title, description, category, brand, price, rating, thumbnail
const PRODUCTS = [

  // ═══════════════════════════════════════════════════
  //  KITCHEN — посуда и кухонные принадлежности
  // ═══════════════════════════════════════════════════
  { title:'Сковорода с антипригарным покрытием 28 см',   desc:'Литая алюминиевая сковорода с керамическим антипригарным покрытием. Равномерно распределяет тепло, подходит для всех видов плит включая индукцию.',                                   cat:'kitchen',  brand:'Tefal',       price:29.99,  rating:4.8, kw:'frying pan' },
  { title:'Кастрюля из нержавеющей стали 5 л',           desc:'Кастрюля из пищевой нержавеющей стали с герметичной крышкой и эргономичными ручками. Идеальна для супов, борщей и варки макарон.',                                                 cat:'kitchen',  brand:'Rondell',     price:34.50,  rating:4.6, kw:'cooking pot stainless' },
  { title:'Разделочная доска деревянная 40×25 см',        desc:'Массивная разделочная доска из бамбука. Не тупит ножи, устойчива к влаге и запахам. Имеет желобок для сбора сока.',                                                                cat:'kitchen',  brand:'BambooHome',  price:12.90,  rating:4.5, kw:'wooden cutting board' },
  { title:'Набор ножей кухонных 6 предметов',             desc:'Набор из 6 профессиональных ножей из высокоуглеродистой нержавеющей стали с эргономичными рукоятками. В комплекте поварской, хлебный, универсальный и ножницы.',                 cat:'kitchen',  brand:'Samura',      price:49.00,  rating:4.7, kw:'kitchen knife set' },
  { title:'Чайник электрический 1.7 л стеклянный',       desc:'Стеклянный электрочайник с LED-подсветкой и быстрым нагревом. Мощность 2200 Вт, автоотключение при закипании и при снятии с подставки.',                                          cat:'kitchen',  brand:'Vitek',       price:24.99,  rating:4.6, kw:'electric glass kettle' },
  { title:'Блендер погружной 700 Вт',                    desc:'Погружной блендер с металлическим стержнем и турборежимом. Измельчает, взбивает и протирает. В комплекте мерный стакан и насадка-чоппер.',                                         cat:'kitchen',  brand:'Braun',       price:39.90,  rating:4.7, kw:'immersion blender kitchen' },
  { title:'Мерные стаканы набор 4 шт.',                  desc:'Набор мерных стаканов из жаропрочного стекла объёмом 250, 500, 750 и 1000 мл. Чёткая шкала, удобные носики для перелива.',                                                        cat:'kitchen',  brand:'Pyrex',       price:11.50,  rating:4.5, kw:'measuring cups kitchen' },
  { title:'Тёрка четырёхсторонняя из нержавейки',        desc:'Четырёхсторонняя тёрка с крупной, мелкой, слайсерной и тонкой гранями. Нескользящее основание, съёмный контейнер для сбора.',                                                     cat:'kitchen',  brand:'Fissman',     price:9.90,   rating:4.4, kw:'box grater kitchen' },
  { title:'Форма для выпечки силиконовая прямоугольная', desc:'Силиконовая форма для кексов и хлеба размером 30×12 см. Выдерживает температуру до 230°C, не требует смазки, легко моется.',                                                        cat:'kitchen',  brand:'Birkmann',    price:8.50,   rating:4.6, kw:'silicone baking mold' },
  { title:'Кофемолка электрическая 200 Вт',              desc:'Компактная кофемолка с ножевым механизмом. Измельчает до 70 г зерна за один раз. Также подходит для специй и орехов.',                                                             cat:'kitchen',  brand:'Bodum',       price:22.00,  rating:4.5, kw:'electric coffee grinder' },
  { title:'Дуршлаг нержавеющая сталь 24 см',             desc:'Глубокий дуршлаг из нержавеющей стали с двумя удобными ручками и устойчивым кольцом-основанием. Мелкие отверстия не пропускают мелкие макароны.',                                  cat:'kitchen',  brand:'Rondell',     price:13.00,  rating:4.5, kw:'colander stainless kitchen' },
  { title:'Лопатка силиконовая термостойкая',            desc:'Силиконовая лопатка с длинной деревянной ручкой выдерживает температуру до 280°C. Не царапает антипригарное покрытие. Гибкая головка.',                                            cat:'kitchen',  brand:'OXO',         price:6.50,   rating:4.7, kw:'silicone spatula cooking' },
  { title:'Скалка деревянная классическая 40 см',        desc:'Тяжёлая буковая скалка диаметром 5 см. Идеально раскатывает тесто для пельменей, пиццы и печенья. Поверхность не требует муки.',                                                   cat:'kitchen',  brand:'BambooHome',  price:7.90,   rating:4.4, kw:'wooden rolling pin baking' },
  { title:'Кухонные весы электронные до 5 кг',           desc:'Точные кухонные весы с погрешностью 1 г. Съёмная металлическая платформа, функция тара, питание от батареек или USB.',                                                             cat:'kitchen',  brand:'Redmond',     price:18.50,  rating:4.8, kw:'digital kitchen scale' },
  { title:'Консервный нож эргономичный',                 desc:'Консервный нож с удобной резиновой рукоятью и усиленным лезвием из нержавеющей стали. Безопасно вскрывает банки без острых краёв.',                                                cat:'kitchen',  brand:'Victorinox',  price:8.00,   rating:4.6, kw:'can opener kitchen' },
  { title:'Контейнер для хранения продуктов 1.5 л',     desc:'Герметичный контейнер из пищевого пластика BPA-free с защёлками. Подходит для холодильника, морозилки и микроволновки.',                                                            cat:'kitchen',  brand:'Sistema',     price:5.90,   rating:4.5, kw:'food storage container' },
  { title:'Чашка фарфоровая с блюдцем 300 мл',          desc:'Элегантная фарфоровая чашка с блюдцем объёмом 300 мл. Белоснежная глазурь, утолщённые стенки сохраняют тепло. Можно мыть в посудомойке.',                                         cat:'kitchen',  brand:'Luminarc',    price:7.50,   rating:4.6, kw:'porcelain cup saucer coffee' },
  { title:'Сотейник с крышкой 2.5 л',                   desc:'Сотейник из литого алюминия с антипригарным покрытием Whitford. Высокие борта, подходит для тушения, жарки и приготовления соусов.',                                               cat:'kitchen',  brand:'Tefal',       price:38.00,  rating:4.7, kw:'saute pan lid cooking' },
  { title:'Открывалка для бутылок и консервов 2-в-1',   desc:'Многофункциональная открывалка из нержавеющей стали. Открывает бутылки с пробками и закаточные крышки без усилий.',                                                                 cat:'kitchen',  brand:'Fissman',     price:4.50,   rating:4.3, kw:'bottle opener kitchen tool' },
  { title:'Противень для духовки 40×30 см',             desc:'Противень из углеродистой стали с антипригарным покрытием. Борта 2.5 см, усиленные края не деформируются при нагреве до 250°C.',                                                   cat:'kitchen',  brand:'Kaiser',      price:16.00,  rating:4.5, kw:'baking sheet oven tray' },

  // ═══════════════════════════════════════════════════
  //  FOOD — продукты питания
  // ═══════════════════════════════════════════════════
  { title:'Кофе молотый Арабика 250 г',                  desc:'Свежеобжаренный кофе 100% Арабика средней обжарки. Богатый аромат тёмного шоколада и лесных ягод. Идеален для турки и кофемашины.',                                                cat:'food',     brand:'Lavazza',     price:8.90,   rating:4.8, kw:'ground coffee arabica' },
  { title:'Чай зелёный листовой 100 г',                  desc:'Высокогорный зелёный чай из провинции Юньнань. Нежный вкус с травяными нотками, богат антиоксидантами. Заваривать при 75–80°C.',                                                   cat:'food',     brand:'Ahmad Tea',   price:6.50,   rating:4.7, kw:'green tea loose leaf' },
  { title:'Масло оливковое Extra Virgin 500 мл',         desc:'Нефильтрованное оливковое масло первого холодного отжима из Греции. Кислотность менее 0.3%. Идеально для салатов и холодных блюд.',                                                cat:'food',     brand:'Gaea',        price:12.90,  rating:4.9, kw:'olive oil bottle' },
  { title:'Мёд цветочный натуральный 500 г',             desc:'Натуральный цветочный мёд из горных лугов Кыргызстана. Без добавок и нагревания. Богат витаминами и ферментами.',                                                                  cat:'food',     brand:'BeeKG',       price:9.50,   rating:4.9, kw:'honey jar natural' },
  { title:'Макароны спагетти 500 г',                     desc:'Классические итальянские спагетти из твёрдых сортов пшеницы. Время варки 8 минут. Сохраняют форму и не слипаются.',                                                                cat:'food',     brand:'Barilla',     price:2.90,   rating:4.6, kw:'spaghetti pasta dry' },
  { title:'Рис круглозерный 1 кг',                       desc:'Отборный круглозерный рис высшего сорта. Хорошо разваривается, идеален для каш, ризотто и суши. Без ГМО.',                                                                         cat:'food',     brand:'Mistral',     price:3.50,   rating:4.5, kw:'white rice grains' },
  { title:'Гречка ядрица 1 кг',                          desc:'Отборная гречневая крупа ядрица первого сорта. Богата белком, железом и витаминами группы B. Время варки 15 минут.',                                                               cat:'food',     brand:'Алтайская',   price:3.20,   rating:4.7, kw:'buckwheat groats bowl' },
  { title:'Томатная паста 500 г',                        desc:'Натуральная томатная паста двойной концентрации. Без крахмала и красителей. Основа для соусов, супов и рагу.',                                                                      cat:'food',     brand:'Помидорка',   price:2.50,   rating:4.5, kw:'tomato paste jar' },
  { title:'Соль морская крупная 1 кг',                   desc:'Натуральная морская соль крупного помола без добавок. Идеальна для засолки, маринадов и кулинарии. Богата микроэлементами.',                                                       cat:'food',     brand:'Экстра',      price:1.90,   rating:4.6, kw:'sea salt coarse' },
  { title:'Сахар-рафинад 1 кг',                          desc:'Белый рафинированный сахар высшего сорта в удобных кубиках. Быстро растворяется в горячих напитках без осадка.',                                                                   cat:'food',     brand:'Ак Шекер',    price:2.20,   rating:4.4, kw:'sugar cubes white' },
  { title:'Мука пшеничная высший сорт 2 кг',            desc:'Пшеничная мука высшего сорта с содержанием клейковины 28%. Идеальна для выпечки хлеба, блинов, пирогов и тортов.',                                                                  cat:'food',     brand:'Сокол',       price:2.80,   rating:4.5, kw:'wheat flour bag baking' },
  { title:'Масло сливочное 82.5% 200 г',                desc:'Натуральное сливочное масло из цельного коровьего молока жирностью 82.5%. Без растительных жиров и консервантов.',                                                                  cat:'food',     brand:'Простоквашино',price:4.20,  rating:4.8, kw:'butter block dairy' },
  { title:'Яблочный уксус натуральный 500 мл',          desc:'Яблочный уксус 6% из свежевыжатого сока яблок методом естественного брожения. Для салатов, маринадов и домашней консервации.',                                                     cat:'food',     brand:'Bragg',       price:5.90,   rating:4.7, kw:'apple cider vinegar bottle' },
  { title:'Чечевица красная 500 г',                     desc:'Очищенная красная чечевица высшего сорта. Готовится без замачивания за 15 минут. Богатый источник растительного белка и клетчатки.',                                                 cat:'food',     brand:'Green',       price:3.80,   rating:4.6, kw:'red lentils legumes' },
  { title:'Консервированные томаты в собственном соку', desc:'Очищенные итальянские томаты сорта Сан-Марцано в собственном соку 400 г. Без консервантов. Основа для пасты и пиццы.',                                                              cat:'food',     brand:'Mutti',       price:3.20,   rating:4.8, kw:'canned tomatoes tin' },
  { title:'Кокосовое молоко 400 мл',                    desc:'Натуральное кокосовое молоко жирностью 17-19% из спелых кокосов Таиланда. Без загустителей. Для карри, супов и выпечки.',                                                           cat:'food',     brand:'Aroy-D',      price:4.50,   rating:4.7, kw:'coconut milk can asian' },
  { title:'Соевый соус классический 200 мл',            desc:'Традиционный японский соевый соус натурального брожения. Выдержан 6 месяцев. Насыщенный умами-вкус без ГМО.',                                                                       cat:'food',     brand:'Kikkoman',    price:5.90,   rating:4.8, kw:'soy sauce bottle japanese' },
  { title:'Овсяные хлопья быстрого приготовления 500 г',desc:'Овсяные хлопья тонкого помола, готовятся за 5 минут. Богаты растворимыми волокнами. Без ароматизаторов и красителей.',                                                              cat:'food',     brand:'Myllyn Paras',price:3.10,  rating:4.6, kw:'oatmeal oats breakfast' },
  { title:'Кунжут белый 200 г',                         desc:'Очищенный белый кунжут высшего сорта. Богат кальцием, цинком и витамином E. Идеален для выпечки, салатов и азиатских блюд.',                                                        cat:'food',     brand:'Organic',     price:4.20,   rating:4.6, kw:'sesame seeds white' },
  { title:'Смесь специй для плова 100 г',               desc:'Традиционная узбекская смесь специй для плова: зира, барбарис, куркума, шафран и кориандр. Без искусственных ароматизаторов.',                                                      cat:'food',     brand:'Камис',       price:3.50,   rating:4.8, kw:'spices blend herbs cooking' },

  // ═══════════════════════════════════════════════════
  //  CLEANING — бытовая химия и уборка
  // ═══════════════════════════════════════════════════
  { title:'Средство для мытья посуды 500 мл',           desc:'Концентрированное средство для мытья посуды с экстрактом алоэ. Отлично удаляет жир даже в холодной воде, не сушит кожу рук.',                                                       cat:'cleaning', brand:'Fairy',       price:3.90,   rating:4.7, kw:'dish soap liquid bottle' },
  { title:'Универсальный чистящий спрей 500 мл',        desc:'Многоцелевой чистящий спрей для кухни и ванной. Удаляет известковый налёт, жир и мыльный осадок. Антибактериальный эффект.',                                                        cat:'cleaning', brand:'Mr.Proper',   price:4.50,   rating:4.6, kw:'cleaning spray bottle household' },
  { title:'Стиральный порошок автомат 3 кг',            desc:'Стиральный порошок для автоматических машин с активными ферментами. Удаляет сложные пятна при температуре от 30°C. 40 стирок.',                                                     cat:'cleaning', brand:'Ariel',       price:14.90,  rating:4.7, kw:'laundry detergent powder box' },
  { title:'Кондиционер для белья с лавандой 1 л',       desc:'Кондиционер для белья с ароматом прованской лаванды. Смягчает волокна ткани, снижает статическое электричество, защищает цвет.',                                                    cat:'cleaning', brand:'Lenor',       price:7.50,   rating:4.6, kw:'fabric softener bottle laundry' },
  { title:'Чистящие таблетки для посудомойки 50 шт.',  desc:'Таблетки 3-в-1 для посудомоечных машин. Содержат соль, ополаскиватель и ферменты. Защищают машину от накипи и оставляют блеск.',                                                    cat:'cleaning', brand:'Finish',      price:12.90,  rating:4.8, kw:'dishwasher tablets pods' },
  { title:'Средство для прочистки труб 1 л',            desc:'Гелевое средство для прочистки засоров. Растворяет волосы, жир и мыльные отложения без механического воздействия за 15 минут.',                                                     cat:'cleaning', brand:'Tiret',       price:5.90,   rating:4.5, kw:'drain cleaner gel bottle' },
  { title:'Губки для мытья посуды 5 шт.',               desc:'Двусторонние губки с жёстким абразивным слоем. Не царапают антипригарные покрытия. Долговечные, не впитывают запахи.',                                                              cat:'cleaning', brand:'Vileda',      price:2.90,   rating:4.5, kw:'kitchen sponge cleaning' },
  { title:'Швабра с отжимом Spin Mop',                  desc:'Ведро со встроенным центрифужным отжимом и насадкой из микрофибры. Чистит без химии, не царапает покрытия. Насадка стирается.',                                                     cat:'cleaning', brand:'Vileda',      price:24.90,  rating:4.7, kw:'spin mop bucket cleaning floor' },
  { title:'Мешки для мусора 60 л 20 шт.',               desc:'Прочные мусорные мешки с завязками объёмом 60 литров. Толстый полиэтилен не рвётся при наполнении. 20 штук в рулоне.',                                                             cat:'cleaning', brand:'Paclan',      price:3.50,   rating:4.5, kw:'trash bags garbage black' },
  { title:'Средство для чистки унитаза 750 мл',         desc:'Гелевое средство с хлором под наклонным носиком. Дезинфицирует, удаляет известковый налёт и ржавчину. Освежает до 12 часов.',                                                      cat:'cleaning', brand:'Domestos',    price:4.90,   rating:4.6, kw:'toilet cleaner gel bathroom' },

  // ═══════════════════════════════════════════════════
  //  BATHROOM — ванная комната и гигиена
  // ═══════════════════════════════════════════════════
  { title:'Шампунь для нормальных волос 400 мл',        desc:'Шампунь с экстрактом кератина и протеинами шёлка. Деликатно очищает, не пересушивает кожу головы, придаёт блеск и объём.',                                                         cat:'bathroom', brand:'Pantene',     price:5.90,   rating:4.6, kw:'shampoo bottle hair' },
  { title:'Гель для душа с ароматом мяты 300 мл',       desc:'Освежающий гель для душа с экстрактом перечной мяты и гиалуроновой кислотой. Очищает, тонизирует и увлажняет кожу.',                                                               cat:'bathroom', brand:'Dove',        price:4.50,   rating:4.5, kw:'shower gel bottle mint' },
  { title:'Зубная щётка мягкая',                        desc:'Зубная щётка с закруглёнными щетинками мягкой жёсткости. Эффективно очищает без вреда для эмали. Эргономичная нескользящая ручка.',                                                cat:'bathroom', brand:'Colgate',     price:2.50,   rating:4.7, kw:'toothbrush dental' },
  { title:'Зубная паста отбеливающая 100 г',            desc:'Зубная паста с активным углём и перекисью карбамида. Отбеливает без абразива, укрепляет эмаль и освежает дыхание на 12 часов.',                                                     cat:'bathroom', brand:'Sensodyne',   price:4.90,   rating:4.7, kw:'toothpaste tube dental' },
  { title:'Крем для рук с вазелином 75 мл',             desc:'Питательный крем для рук с вазелином, глицерином и пантенолом. Быстро впитывается, защищает от обветривания и сухости.',                                                            cat:'bathroom', brand:'Nivea',       price:3.50,   rating:4.6, kw:'hand cream moisturizer tube' },
  { title:'Дезодорант роликовый мужской 50 мл',         desc:'Роликовый антиперспирант 48ч с минеральными кристаллами. Не оставляет белых следов и пятен на одежде. Без спирта.',                                                                 cat:'bathroom', brand:'Dove Men',    price:4.50,   rating:4.5, kw:'deodorant roll-on men' },
  { title:'Бритвенный станок мужской 3 лезвия',         desc:'Одноразовый станок с тройным лезвием и полоской с алоэ вера. Мягкое скольжение, снижает раздражение кожи. Упаковка 5 шт.',                                                         cat:'bathroom', brand:'Gillette',    price:6.90,   rating:4.6, kw:'razor shaving men' },
  { title:'Расчёска для распутывания влажных волос',    desc:'Расчёска из гибкого пластика с редкими зубцами. Бережно распутывает влажные волосы без разрывов. Антистатическое покрытие.',                                                        cat:'bathroom', brand:'Tangle Teezer',price:8.50,  rating:4.8, kw:'hair brush comb detangle' },
  { title:'Полотенце банное 70×140 см хлопок',          desc:'Мягкое банное полотенце из 100% хлопка плотностью 550 г/м². Хорошо впитывает, быстро сохнет. Выдерживает стирку при 60°C.',                                                        cat:'bathroom', brand:'Nusa',        price:12.90,  rating:4.7, kw:'bath towel cotton fluffy' },
  { title:'Жидкое мыло с экстрактом алоэ 300 мл',      desc:'Антибактериальное жидкое мыло с экстрактом алоэ вера и витамином E. Мягко очищает, не нарушает pH кожи. Дозатор-помпа.',                                                           cat:'bathroom', brand:'Dettol',      price:3.90,   rating:4.6, kw:'liquid soap pump bottle' },

  // ═══════════════════════════════════════════════════
  //  HOME — товары для дома
  // ═══════════════════════════════════════════════════
  { title:'Подушка декоративная 45×45 см',              desc:'Мягкая декоративная подушка с наполнителем из силиконового волокна. Чехол из хлопка с геометрическим принтом. Съёмный, стирается.',                                                 cat:'home',     brand:'IKEA',        price:8.90,   rating:4.5, kw:'decorative pillow cushion' },
  { title:'Плед флисовый 130×150 см',                   desc:'Тёплый флисовый плед из двустороннего микрофибра. Мягкий, лёгкий, не линяет и не скатывается. Машинная стирка при 40°C.',                                                          cat:'home',     brand:'Dormeo',      price:18.90,  rating:4.7, kw:'fleece blanket cozy' },
  { title:'Органайзер для хранения на стол',            desc:'Настольный органайзер с 5 отделениями из бамбука. Идеален для канцтоваров, косметики или кухонных принадлежностей.',                                                                cat:'home',     brand:'BambooHome',  price:14.50,  rating:4.6, kw:'desk organizer bamboo storage' },
  { title:'Лампа настольная светодиодная с USB',        desc:'Настольная LED-лампа с 5 уровнями яркости и 3 цветовыми режимами. USB-порт для зарядки устройств, гибкая шея 360°.',                                                               cat:'home',     brand:'Xiaomi',      price:19.90,  rating:4.7, kw:'led desk lamp usb light' },
  { title:'Вешалка напольная для одежды металлическая', desc:'Стильная напольная вешалка из хромированного металла с 2 перекладинами и полкой для обуви. Нагрузка до 20 кг. Сборка без инструментов.',                                            cat:'home',     brand:'Ikea',        price:29.90,  rating:4.5, kw:'clothes rack metal floor' },
  { title:'Корзина плетёная для белья 50 л',            desc:'Просторная корзина для белья из гиацинта. Естественная вентиляция, съёмный хлопковый вкладыш. Ручки для переноски.',                                                                cat:'home',     brand:'Relaxdays',   price:22.90,  rating:4.6, kw:'laundry basket wicker' },
  { title:'Зеркало настенное 40×60 см в деревянной раме',desc:'Прямоугольное настенное зеркало с рамкой из массива дуба. Входящий крепёж, подходит для горизонтального и вертикального монтажа.',                                                 cat:'home',     brand:'LaHome',      price:34.90,  rating:4.6, kw:'wall mirror wooden frame bedroom' },
  { title:'Диффузор ароматический с тростниками 100 мл',desc:'Диффузор с ароматом сандала и ванили. В комплекте 8 тростников из ротанга. Равномерно наполняет комнату ароматом до 6 недель.',                                                     cat:'home',     brand:'Yankee',      price:12.90,  rating:4.7, kw:'reed diffuser aromatherapy home' },
  { title:'Подставка для цветочного горшка 25 см',      desc:'Подставка для комнатных растений на колёсиках из нержавеющей стали. Диаметр 25 см, выдерживает до 25 кг. Защищает пол.',                                                           cat:'home',     brand:'IKEA',        price:9.50,   rating:4.5, kw:'plant pot stand indoor' },
  { title:'Органайзер для проводов и зарядок',          desc:'Компактный органайзер для кабелей с 3 эластичными петлями и карабином. Избавит стол от беспорядка. Из веганской кожи.',                                                             cat:'home',     brand:'Allocacoc',   price:7.90,   rating:4.6, kw:'cable organizer desk cord management' },

  // ═══════════════════════════════════════════════════
  //  BABIES — товары для детей
  // ═══════════════════════════════════════════════════
  { title:'Каша овсяная молочная детская 200 г',        desc:'Быстрорастворимая молочная каша для детей от 5 месяцев. Обогащена железом, кальцием и витаминами. Без соли и сахара.',                                                              cat:'babies',   brand:'Nestle',      price:4.50,   rating:4.8, kw:'baby porridge oatmeal' },
  { title:'Подгузники детские размер 3 (6-10 кг) 54 шт.',desc:'Подгузники с мягкими оборками и дышащим внешним слоем. Суперабсорбент держит до 12 часов. Без хлора, с алоэ вера.',                                                               cat:'babies',   brand:'Huggies',     price:18.90,  rating:4.7, kw:'baby diapers nappies' },
  { title:'Бутылочка для кормления 250 мл',             desc:'Бутылочка из боросиликатного стекла с мягкой силиконовой соской. Физиологичная соска имитирует грудь. BPA-free, стерилизуется.',                                                    cat:'babies',   brand:'Philips Avent',price:12.50, rating:4.8, kw:'baby bottle feeding glass' },
  { title:'Крем под подгузник 100 мл',                  desc:'Защитный крем с оксидом цинка 10% и пантенолом. Лечит и предотвращает пелёночный дерматит. Гипоаллергенный, без парабенов.',                                                       cat:'babies',   brand:'Bepanthen',   price:7.90,   rating:4.9, kw:'diaper rash cream baby' },
  { title:'Прорезыватель силиконовый охлаждающий',      desc:'Безопасный прорезыватель из пищевого силикона в форме ёжика. Можно охладить в холодильнике. Сертифицирован для детей от 3 месяцев.',                                                cat:'babies',   brand:'Nuby',        price:6.90,   rating:4.7, kw:'baby teether silicone' },

  // ═══════════════════════════════════════════════════
  //  GARDEN — сад и огород
  // ═══════════════════════════════════════════════════
  { title:'Садовые перчатки нейлоновые с покрытием L',  desc:'Рабочие перчатки с нейлоновой основой и нитриловым покрытием ладони. Защищают от порезов и колючек, позволяют чувствовать предметы.',                                              cat:'garden',   brand:'Gardena',     price:4.90,   rating:4.6, kw:'garden gloves work' },
  { title:'Лейка пластиковая 8 л с рассеивателем',     desc:'Лёгкая пластиковая лейка объёмом 8 литров со съёмным рассеивателем. Эргономичная ручка, широкое горлышко для удобного наполнения.',                                                cat:'garden',   brand:'Gardena',     price:9.90,   rating:4.5, kw:'watering can garden' },
  { title:'Грунт универсальный для комнатных растений 5 л',desc:'Питательный грунт на основе торфа с перлитом и гуматами. Нейтральный pH 6.0-6.5. Подходит для большинства комнатных растений.',                                                  cat:'garden',   brand:'Bona Forte',  price:4.50,   rating:4.6, kw:'potting soil mix plants' },
  { title:'Семена укропа 3 г',                          desc:'Семена укропа сорта «Кибрай» высшей категории. Устойчив к жаре, даёт обильную зелень. Упаковка на 3 г с инструкцией.',                                                             cat:'garden',   brand:'Семена',      price:1.20,   rating:4.5, kw:'dill seeds garden herbs' },
  { title:'Удобрение жидкое для томатов 500 мл',        desc:'Минеральное жидкое удобрение с повышенным содержанием калия и фосфора для томатов, перцев и баклажанов в период плодоношения.',                                                    cat:'garden',   brand:'Агрикола',    price:5.90,   rating:4.7, kw:'liquid fertilizer tomato plants' },

  // ═══════════════════════════════════════════════════
  //  PET CARE — уход за животными
  // ═══════════════════════════════════════════════════
  { title:'Корм для кошек с лососем 400 г',             desc:'Сухой корм для взрослых кошек с лососем и рисом. Содержит таурин для здоровья сердца, Омега-3 для блестящей шерсти. Без ГМО.',                                                     cat:'pets',     brand:'Royal Canin', price:7.90,   rating:4.8, kw:'cat food dry salmon' },
  { title:'Корм влажный для собак говядина 850 г',      desc:'Влажный корм для собак средних пород с говядиной и овощами. Натуральный бульон без красителей и консервантов. Суточная порция.',                                                    cat:'pets',     brand:'Pedigree',    price:5.50,   rating:4.6, kw:'dog food wet tin beef' },
  { title:'Наполнитель комкующийся для кошачьего лотка 5 кг',desc:'Бентонитовый комкующийся наполнитель с нейтрализатором запаха. Образует плотные комки, легко убирается. Низкое пылеобразование.',                                             cat:'pets',     brand:'Catsan',      price:9.90,   rating:4.7, kw:'cat litter clumping' },
  { title:'Поводок нейлоновый для собаки 1.5 м',        desc:'Прочный нейлоновый поводок длиной 1.5 м с карабином из нержавеющей стали. Ширина 2.5 см, нагрузка до 80 кг. Удобная ручка.',                                                      cat:'pets',     brand:'Trixie',      price:6.50,   rating:4.5, kw:'dog leash nylon' },
  { title:'Миска двойная для кошки из нержавейки',      desc:'Двойная миска на нескользящей резиновой подставке. Чаши из пищевой нержавеющей стали объёмом 250 мл каждая. Легко моется.',                                                        cat:'pets',     brand:'Ferplast',    price:8.90,   rating:4.6, kw:'cat bowl double stainless' },

  // ═══════════════════════════════════════════════════
  //  STATIONERY — канцтовары
  // ═══════════════════════════════════════════════════
  { title:'Ручка шариковая 0.7 мм синяя (12 шт.)',      desc:'Набор шариковых ручек с масляными синими чернилами. Пишет мягко и чётко без подтёков. Прозрачный корпус, металлический наконечник.',                                               cat:'stationery',brand:'Pilot',      price:5.90,   rating:4.7, kw:'ballpoint pen blue writing' },
  { title:'Тетрадь общая А4 96 листов клетка',          desc:'Тетрадь в клетку с плотной обложкой 230 г/м². Белая бумага 80 г/м² без желтизны. Сшитый блок, не распадается.',                                                                   cat:'stationery',brand:'Hatber',     price:2.90,   rating:4.5, kw:'notebook lined school' },
  { title:'Маркеры цветные 24 цвета',                   desc:'Набор двусторонних маркеров: тонкий (0.4 мм) и широкий (4 мм) концы. Интенсивные пигменты, спиртовая основа, не размывается водой.',                                              cat:'stationery',brand:'Stabilo',    price:12.50,  rating:4.7, kw:'colored markers felt pens set' },
  { title:'Степлер настольный до 30 листов',            desc:'Металлический степлер для листов до 30 мм. Механизм антиджем, нижняя скоба открывается для пробивания доски. Скобы №24/6.',                                                        cat:'stationery',brand:'Maped',      price:8.90,   rating:4.6, kw:'stapler office desk' },
  { title:'Клей-карандаш 21 г',                        desc:'Клей-карандаш из синтетического полимера. Наносится ровно без разводов, быстро сохнет. Подходит для бумаги, картона и фото.',                                                        cat:'stationery',brand:'Kores',      price:1.90,   rating:4.5, kw:'glue stick stationery' },
]

// Дополнения — ещё товары до 500
const EXTRA_ITEMS = [
  // kitchen continued
  { title:'Таймер механический кухонный 60 мин',        desc:'Механический кухонный таймер с громким сигналом. Диапазон 60 минут, точность ±30 с. Без батареек, классический циферблат.',                                                        cat:'kitchen',  brand:'Kitchen',     price:7.90,   rating:4.4, kw:'kitchen timer mechanical' },
  { title:'Нож для чистки овощей',                      desc:'Небольшой нож для чистки и нарезки овощей с лезвием 9 см из нержавеющей стали. Рукоять из ABS-пластика, удобно лежит в ладони.',                                                   cat:'kitchen',  brand:'Tramontina',  price:5.50,   rating:4.5, kw:'paring knife vegetable' },
  { title:'Ложка деревянная большая 30 см',             desc:'Ложка из берёзы для помешивания и подачи блюд. Длина 30 см, выдерживает высокие температуры, не впитывает запахи.',                                                                 cat:'kitchen',  brand:'BambooHome',  price:3.90,   rating:4.4, kw:'wooden spoon cooking stirring' },
  { title:'Термос для напитков 500 мл',                 desc:'Вакуумный термос из двухслойной нержавеющей стали. Держит тепло 12 часов, холод 24 часа. Кнопочная крышка-поилка.',                                                               cat:'kitchen',  brand:'Thermos',     price:22.90,  rating:4.8, kw:'thermos flask vacuum insulated' },
  { title:'Доска для подачи и нарезки из акации',       desc:'Доска из массива акации 35×25 см с желобком. Красивая текстура дерева, подходит для подачи сыров, мясных нарезок и фруктов.',                                                      cat:'kitchen',  brand:'Woodcraft',   price:19.90,  rating:4.7, kw:'acacia wood serving board' },
  { title:'Венчик кухонный нержавеющий 27 см',          desc:'Классический кухонный венчик из 8 прутьев нержавеющей стали. Удобно взбивает яйца, соусы и сливки. Длина 27 см.',                                                                  cat:'kitchen',  brand:'Fissman',     price:5.90,   rating:4.5, kw:'wire whisk kitchen' },
  { title:'Кухонные ножницы многофункциональные',       desc:'Профессиональные кухонные ножницы из нержавеющей стали с зазубренным лезвием. Разрезают мясо, рыбу, зелень и упаковку.',                                                           cat:'kitchen',  brand:'Fiskars',     price:11.90,  rating:4.7, kw:'kitchen scissors shears' },
  { title:'Пресс для чеснока хромированный',            desc:'Пресс для чеснока из цинкового сплава с хромированным покрытием. Выжимает чеснок вместе с кожурой, легко чистится.',                                                               cat:'kitchen',  brand:'Rondell',     price:8.90,   rating:4.6, kw:'garlic press crusher' },
  { title:'Крышка универсальная стеклянная 26 см',      desc:'Универсальная стеклянная крышка с силиконовым ободком диаметром 26 см. Подходит для большинства кастрюль и сковород.',                                                              cat:'kitchen',  brand:'Pyrex',       price:9.50,   rating:4.5, kw:'glass lid pot pan' },
  { title:'Держатель для бумажных полотенец настенный', desc:'Настенный держатель для бумажных полотенец из нержавеющей стали. Монтаж на шурупы или двусторонний скотч. Легко снимается рулон.',                                                 cat:'kitchen',  brand:'Brabantia',   price:12.90,  rating:4.6, kw:'paper towel holder wall kitchen' },
  // food continued
  { title:'Кокосовый сахар 250 г',                      desc:'Нерафинированный кокосовый сахар с низким гликемическим индексом (35). Карамельный вкус, подходит для выпечки и горячих напитков.',                                                 cat:'food',     brand:'Organic',     price:5.90,   rating:4.7, kw:'coconut sugar brown organic' },
  { title:'Арахисовое масло без добавок 400 г',         desc:'100% натуральное арахисовое масло из жареного арахиса без соли, сахара и пальмового масла. Источник белка и полезных жиров.',                                                       cat:'food',     brand:'NaturFood',   price:7.50,   rating:4.8, kw:'peanut butter jar natural' },
  { title:'Нут сухой 500 г',                            desc:'Отборный нут высшего сорта. Богат белком (20 г/100 г), клетчаткой и железом. Основа для хумуса, фалафеля и карри.',                                                                 cat:'food',     brand:'Green',       price:4.20,   rating:4.6, kw:'chickpeas dry legumes' },
  { title:'Паприка сладкая молотая 100 г',              desc:'Молотая сладкая паприка из Венгрии. Яркий красный цвет, насыщенный аромат. Придаёт блюдам характерный вкус и аппетитный цвет.',                                                    cat:'food',     brand:'Камис',       price:3.50,   rating:4.7, kw:'paprika powder spice red' },
  { title:'Кукурузный крахмал 250 г',                   desc:'Кукурузный крахмал высшей очистки. Загущает соусы и кремы, делает тесто нежным. Без ГМО, не содержит глютен.',                                                                     cat:'food',     brand:'АМБ',         price:2.20,   rating:4.5, kw:'cornstarch powder baking' },
  { title:'Изюм светлый 300 г',                         desc:'Изюм из сорта Кишмиш без косточек, высушенный естественным способом. Без масла и диоксида серы. Богат железом и калием.',                                                          cat:'food',     brand:'Organic',     price:5.20,   rating:4.6, kw:'raisins dried fruit natural' },
  { title:'Консервированная кукуруза 340 г',            desc:'Сладкая кукуруза в собственном соке. Без добавления сахара. Идеальна для салатов, гарниров и выпечки. Без ГМО.',                                                                   cat:'food',     brand:'Bonduelle',   price:2.90,   rating:4.7, kw:'corn tin canned vegetables' },
  { title:'Чай чёрный Английский Завтрак 100 пакетиков',desc:'Крепкий чёрный чай из смеси Цейлона и Кении. Выраженный солодовый вкус, идеален с молоком. 100 пакетиков в металлической банке.',                                                  cat:'food',     brand:'Twinings',    price:9.90,   rating:4.8, kw:'black tea bags box english' },
  { title:'Масло подсолнечное рафинированное 1 л',      desc:'Рафинированное дезодорированное подсолнечное масло первого отжима. Без осадка, нейтральный вкус. Подходит для жарки и заправок.',                                                   cat:'food',     brand:'Золотая',     price:3.90,   rating:4.5, kw:'sunflower oil bottle cooking' },
  { title:'Мюсли с ягодами и орехами 500 г',            desc:'Запечённые мюсли с овсяными хлопьями, малиной, черникой, миндалём и грецким орехом. Без сахара-рафинада. Богаты клетчаткой.',                                                      cat:'food',     brand:'Sante',       price:6.90,   rating:4.7, kw:'muesli granola breakfast nuts' },
]

// Собираем все товары
const ALL_PRODUCTS = [...PRODUCTS, ...EXTRA_ITEMS]

// Генерируем оставшиеся до 500 путём вариаций
function makeVariants(base, count) {
  const variants = []
  const sizes  = ['маленький','средний','большой','экономный','профессиональный','премиум','эко']
  const colors = ['белый','чёрный','серый','синий','зелёный','красный','бежевый']
  const suffix = ['набор','комплект','упаковка','про','плюс','лайт','мини']
  let i = 0
  while (variants.length < count) {
    const src = base[i % base.length]
    const v = sizes[i % sizes.length]
    const s = suffix[Math.floor(i / sizes.length) % suffix.length]
    variants.push({
      title:       `${src.title} — ${v} ${s}`,
      desc:        src.desc,
      cat:         src.cat,
      brand:       src.brand,
      price:       Math.round((src.price * (0.7 + (i % 7) * 0.1)) * 100) / 100,
      rating:      Math.min(5, Math.round((src.rating * 10 + (i % 3) - 1)) / 10),
      kw:          src.kw,
    })
    i++
  }
  return variants
}

const TARGET = 500
const remaining = TARGET - ALL_PRODUCTS.length
const FINAL_PRODUCTS = remaining > 0
  ? [...ALL_PRODUCTS, ...makeVariants(ALL_PRODUCTS, remaining)]
  : ALL_PRODUCTS.slice(0, TARGET)

// ── Main ──────────────────────────────────────────────────────────────────────
async function main() {
  const env = loadEnv()
  const saPath = env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (!saPath) { console.error('❌ FIREBASE_SERVICE_ACCOUNT_PATH not set'); process.exit(1) }

  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'))
  if (!getApps().length) initializeApp({ credential: cert(sa) })
  const db = getFirestore()
  db.settings({ preferRest: true })

  // Step 1: Delete all existing products
  console.log('🗑️  Deleting existing products...')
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
  console.log(`\n   ✅ Deleted ${deleted} products.\n`)

  // Step 2: Write 500 new products
  console.log(`📦 Writing ${FINAL_PRODUCTS.length} household products...\n`)
  let done = 0
  let idx  = 0

  for (let i = 0; i < FINAL_PRODUCTS.length; i += 400) {
    const batch = db.batch()
    for (const p of FINAL_PRODUCTS.slice(i, i + 400)) {
      const ref  = db.collection('products').doc()
      const id   = ref.id
      const slug = String(p.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      // Use stable direct Unsplash URLs matching the product keyword
      const thumbnail = getImg(p.kw, idx)
      batch.set(ref, {
        id,
        key:         `${id}-${slug}`,
        title:       p.title,
        description: p.desc,
        category:    p.cat,
        brand:       p.brand,
        price:       p.price,
        rating:      p.rating,
        thumbnail,
        createdAt:   FieldValue.serverTimestamp(),
      })
      done++
      idx++
    }
    await batch.commit()
    process.stdout.write(`\r✅ Written: ${done} / ${FINAL_PRODUCTS.length}   `)
  }

  console.log(`\n\n🎉 Done! ${done} products in Firestore.\n`)
  console.log('Categories used:', [...new Set(FINAL_PRODUCTS.map(p => p.cat))].join(', '))
}

main().catch(e => { console.error('\n❌', e.stack || e.message); process.exitCode = 1 })
