/**
 * Развёртывает правила безопасности Firestore.
 */
'use strict'

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0'

const fs   = require('fs')
const path = require('path')
const https = require('https')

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

async function getAccessToken(serviceAccount) {
  // Use google-auth-library if available, otherwise manual JWT
  try {
    const { GoogleAuth } = require('google-auth-library')
    const auth = new GoogleAuth({
      credentials: serviceAccount,
      scopes: ['https://www.googleapis.com/auth/cloud-platform'],
    })
    const client = await auth.getClient()
    const token = await client.getAccessToken()
    return token.token
  } catch {
    throw new Error('google-auth-library not found. Install it: npm i google-auth-library')
  }
}

function httpsRequest(options, body) {
  return new Promise((resolve, reject) => {
    const req = https.request({ ...options, rejectUnauthorized: false }, (res) => {
      let data = ''
      res.on('data', c => data += c)
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }) }
        catch { resolve({ status: res.statusCode, body: data }) }
      })
    })
    req.on('error', reject)
    if (body) req.write(body)
    req.end()
  })
}

async function main() {
  const env = loadEnv()
  const saPath = env.FIREBASE_SERVICE_ACCOUNT_PATH
  if (!saPath) { console.error('❌ FIREBASE_SERVICE_ACCOUNT_PATH not set'); process.exit(1) }

  const sa = JSON.parse(fs.readFileSync(saPath, 'utf8'))
  const projectId = sa.project_id
  const rulesContent = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8')

  console.log(`📋 Deploying Firestore rules to project: ${projectId}`)

  const token = await getAccessToken(sa)

  const body = JSON.stringify({
    source: { files: [{ name: 'firestore.rules', content: rulesContent }] },
  })

  const result = await httpsRequest({
    hostname: 'firebaserules.googleapis.com',
    path: `/v1/projects/${projectId}/rulesets`,
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(body),
    },
  }, body)

  if (result.status !== 200) {
    console.error('❌ Failed to create ruleset:', JSON.stringify(result.body, null, 2))
    process.exit(1)
  }

  const rulesetName = result.body.name
  console.log('✅ Ruleset created:', rulesetName)

  // Release the ruleset
  const releaseBody = JSON.stringify({
    release: {
      name: `projects/${projectId}/releases/cloud.firestore`,
      rulesetName,
    },
  })

  const releaseResult = await httpsRequest({
    hostname: 'firebaserules.googleapis.com',
    path: `/v1/projects/${projectId}/releases/cloud.firestore`,
    method: 'PATCH',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(releaseBody),
    },
  }, releaseBody)

  if (releaseResult.status === 200) {
    console.log('🎉 Rules deployed successfully!\n')
  } else {
    // Try POST if PATCH didn't work
    const postResult = await httpsRequest({
      hostname: 'firebaserules.googleapis.com',
      path: `/v1/projects/${projectId}/releases`,
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(releaseBody),
      },
    }, releaseBody)
    if (postResult.status === 200 || postResult.status === 409) {
      console.log('🎉 Rules deployed!\n')
    } else {
      console.error('❌ Release failed:', JSON.stringify(postResult.body, null, 2))
      process.exit(1)
    }
  }
}

main().catch(e => { console.error('❌', e.message); process.exitCode = 1 })
