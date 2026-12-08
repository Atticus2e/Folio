/**
 * Folio cloud API.
 *
 * Accounts and books live in D1 so a book follows you to another device.
 * Design rules:
 *  - Passwords are hashed here with PBKDF2, never stored or logged.
 *  - Sessions are random bearer tokens; the database keeps only their hash.
 *  - A book is one JSON document per account, written atomically.
 *  - Saves carry the revision they were based on. A stale write gets a 409 with
 *    the current book instead of silently overwriting another device.
 *  - Requests may come from the web origin or from the Capacitor web view, so
 *    bearer-token CORS is allowed. No cookies are used, so `*` is safe here.
 */

import { ensureSchema } from './schema'
import { forgotPassword, resetPassword } from './passwordReset'
import { forgetBackups, listBackups, maybeSnapshot, restoreBackup } from './backups'

export interface Env {
  DB: D1Database
  /** Optional: required only for Google sign-in. */
  GOOGLE_CLIENT_ID?: string
  /** Optional: enables password-reset emails. Without it, links are logged. */
  RESEND_API_KEY?: string
  /** Optional: the From address those emails are sent as. */
  MAIL_FROM?: string
}

const SESSION_DAYS = 30
const MAX_BOOK_BYTES = 2_000_000

type AccountRow = {
  id: string
  email: string
  name: string
  kind: 'personal' | 'business'
  provider: 'email' | 'google'
  salt: string | null
  password_hash: string | null
  google_sub: string | null
  avatar_url: string | null
  business: string | null
  created_at: string
  updated_at: string
}

/* ---------- small helpers ---------- */

const enc = new TextEncoder()

function json(body: unknown, status = 200, extra: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...cors(),
      ...extra,
    },
  })
}

function fail(message: string, status = 400) {
  return json({ error: message }, status)
}

function cors() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-max-age': '86400',
  }
}

function base64url(bytes: Uint8Array) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64url(value: string) {
  const s = value.replace(/-/g, '+').replace(/_/g, '/')
  const padded = s + '='.repeat((4 - (s.length % 4)) % 4)
  const raw = atob(padded)
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(value))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function randomToken(bytes = 32) {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)))
}

async function readJson<T>(request: Request): Promise<T | null> {
  try {
    const text = await request.text()
    if (text.length > MAX_BOOK_BYTES + 10_000) return null
    return JSON.parse(text) as T
  } catch {
    return null
  }
}

/* ---------- passwords ---------- */

/**
 * Cloudflare Workers refuse PBKDF2 above 100,000 iterations
 * ("Pbkdf2 failed: iteration counts above 100000 are not supported"). Local
 * `wrangler dev` uses the same runtime, so a higher number only shows up as a
 * 500 in production — this was a real bug once. 100,000 is the ceiling and also
 * the floor for new hashes.
 */
const PBKDF2_ITERATIONS = 100_000
const PBKDF2_MAX = 100_000

async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS)
  return {
    salt: base64url(salt),
    hash: `pbkdf2$${PBKDF2_ITERATIONS}$${base64url(hash)}`,
  }
}

/**
 * Verification result. `legacy` means the row was written before the 100k
 * ceiling existed (210,000 iterations), which the Workers runtime cannot compute
 * at all — PBKDF2 work cannot be split across calls. Those rows can only be
 * replaced, never checked, so the caller says so instead of reporting a wrong
 * password.
 */
export type PasswordCheck = 'ok' | 'wrong' | 'legacy'

export async function verifyPasswordHash(
  password: string,
  salt: string,
  stored: string,
): Promise<PasswordCheck> {
  const [scheme, iterations, expected] = stored.split('$')
  if (scheme !== 'pbkdf2' || !iterations || !expected) return 'wrong'
  const count = Number(iterations)
  if (!Number.isFinite(count) || count <= 0) return 'wrong'
  if (count > PBKDF2_MAX) return 'legacy'

  const hash = await pbkdf2(password, fromBase64url(salt), count)
  const b = fromBase64url(expected)
  if (hash.length !== b.length) return 'wrong'
  // constant-time compare
  let diff = 0
  for (let i = 0; i < hash.length; i++) diff |= hash[i] ^ b[i]
  return diff === 0 ? 'ok' : 'wrong'
}

/* ---------- sessions ---------- */

async function createSession(env: Env, accountId: string) {
  const token = randomToken()
  const now = new Date()
  const expires = new Date(now.getTime() + SESSION_DAYS * 86_400_000)
  await env.DB.prepare(
    'INSERT INTO sessions (token_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  )
    .bind(await sha256Hex(token), accountId, now.toISOString(), expires.toISOString())
    .run()
  return { token, expiresAt: expires.toISOString() }
}

async function sessionAccount(request: Request, env: Env): Promise<AccountRow | null> {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!token) return null
  const tokenHash = await sha256Hex(token)
  const row = await env.DB.prepare(
    `SELECT a.* FROM sessions s JOIN accounts a ON a.id = s.account_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
    .bind(tokenHash, new Date().toISOString())
    .first<AccountRow>()
  return row ?? null
}

export function publicAccount(row: AccountRow) {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    kind: row.kind,
    provider: row.provider,
    avatarUrl: row.avatar_url ?? undefined,
    business: row.business ? JSON.parse(row.business) : undefined,
    createdAt: row.created_at,
  }
}

/* ---------- Google ID tokens ---------- */

const GOOGLE_JWKS = 'https://www.googleapis.com/oauth2/v3/certs'

type Jwk = JsonWebKey & { kid?: string }

/**
 * Verify a Google ID token. Signature, issuer, audience and expiry all have to
 * check out before the identity is trusted — an unverified token would let
 * anyone claim any email address. `jwksUrl` is a parameter so this can be
 * tested against a local key set.
 */
export async function verifyGoogleIdToken(
  credential: string,
  clientId: string,
  jwksUrl = GOOGLE_JWKS,
  now = Date.now(),
) {
  const parts = credential.split('.')
  if (parts.length !== 3) return null
  const [headerB64, payloadB64, signatureB64] = parts

  let header: { alg?: string; kid?: string }
  let payload: {
    iss?: string
    aud?: string
    exp?: number
    sub?: string
    email?: string
    email_verified?: boolean | string
    name?: string
    picture?: string
  }
  try {
    header = JSON.parse(new TextDecoder().decode(fromBase64url(headerB64)))
    payload = JSON.parse(new TextDecoder().decode(fromBase64url(payloadB64)))
  } catch {
    return null
  }

  if (header.alg !== 'RS256') return null
  if (payload.iss !== 'accounts.google.com' && payload.iss !== 'https://accounts.google.com') return null
  if (payload.aud !== clientId) return null
  if (!payload.exp || payload.exp * 1000 <= now) return null
  if (!payload.email || !payload.sub) return null

  const response = await fetch(jwksUrl, { cf: { cacheTtl: 3600 } })
  if (!response.ok) return null
  const { keys } = (await response.json()) as { keys?: Jwk[] }
  const jwk = keys?.find((k) => !header.kid || k.kid === header.kid)
  if (!jwk) return null

  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const ok = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    key,
    fromBase64url(signatureB64),
    enc.encode(`${headerB64}.${payloadB64}`),
  )
  if (!ok) return null

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name ?? payload.email.split('@')[0],
    picture: payload.picture,
  }
}

/* ---------- input checks ---------- */

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function cleanName(value: unknown, max = 60) {
  return typeof value === 'string' ? value.trim().slice(0, max) : ''
}

function checkBusiness(value: unknown) {
  if (!value || typeof value !== 'object') return null
  const b = value as { name?: unknown; model?: unknown; tracksCogs?: unknown; targetMargin?: unknown }
  const name = cleanName(b.name, 60)
  if (!name) return null
  const models = ['services', 'products', 'subscription', 'mixed']
  const model = models.includes(String(b.model)) ? String(b.model) : 'services'
  const margin = Number(b.targetMargin)
  return {
    name,
    model,
    tracksCogs: Boolean(b.tracksCogs),
    targetMargin: Number.isFinite(margin) ? Math.min(90, Math.max(0, Math.round(margin))) : 20,
  }
}

function checkBook(document: unknown) {
  if (!document || typeof document !== 'object') return 'That book is not readable.'
  const book = document as { version?: unknown; entries?: unknown; recurring?: unknown; goals?: unknown }
  if (book.version !== 1) return 'That book is from an unknown version.'
  if (!Array.isArray(book.entries) || !Array.isArray(book.recurring) || !Array.isArray(book.goals)) {
    return 'That book is missing its lines.'
  }
  return null
}

/* ---------- routes ---------- */

/** Cloudflare attaches the visitor's country to every request as `cf.country`. */
function requestCountry(request: Request): string | null {
  const cf = (request as Request & { cf?: { country?: string } }).cf
  const country = cf?.country
  return typeof country === 'string' && /^[A-Z]{2}$/.test(country) ? country : null
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors() })
    }

    if (!url.pathname.startsWith('/api/')) {
      return fail('Not found.', 404)
    }

    // Health must answer even if the database is still being created.
    if (url.pathname.replace(/\/+$/, '') !== '/api/health') {
      await ensureSchema(env.DB)
    }

    const route = `${request.method} ${url.pathname.replace(/\/+$/, '')}`

    try {
      switch (route) {
        case 'GET /api/health':
          return json({ ok: true })

        case 'GET /api/config':
          // The client id is public by design; it is the browser that shows the
          // Google button. The secret, if any, never leaves the server.
          //
          // `country` is Cloudflare's read on where the request came from. It is
          // used only to suggest a starting currency — a suggestion the reader
          // can ignore, so its accuracy is not load-bearing.
          return json({
            google: Boolean(env.GOOGLE_CLIENT_ID),
            googleClientId: env.GOOGLE_CLIENT_ID ?? '',
            country: requestCountry(request),
          })

        case 'POST /api/auth/signup':
          return await signup(request, env)

        case 'POST /api/auth/login':
          return await login(request, env)

        case 'POST /api/auth/google':
          return await googleSignIn(request, env)

        case 'POST /api/auth/logout':
          return await logout(request, env)

        case 'GET /api/me':
          return await me(request, env)

        case 'GET /api/book':
          return await getBook(request, env)

        case 'PUT /api/book':
          return await putBook(request, env)

        case 'PATCH /api/account':
          return await patchAccount(request, env)

        case 'POST /api/account/password':
          return await changePassword(request, env)

        case 'POST /api/auth/forgot':
          return await forgotPassword(request, env)

        case 'POST /api/auth/reset':
          return await resetPassword(request, env)

        case 'GET /api/backups':
          return await getBackups(request, env)

        case 'POST /api/backups/restore':
          return await restoreBook(request, env)

        case 'DELETE /api/account':
          return await deleteAccount(request, env)

        default:
          return fail('Not found.', 404)
      }
    } catch (error) {
      console.error('folio api error', error)
      return fail('The server could not finish that. Try again.', 500)
    }
  },
} satisfies ExportedHandler<Env>

async function signup(request: Request, env: Env) {
  const body = await readJson<{
    name?: string
    email?: string
    password?: string
    kind?: string
    business?: unknown
  }>(request)
  if (!body) return fail('That request could not be read.')

  const name = cleanName(body.name)
  const email = cleanName(body.email, 200).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  const kind = body.kind === 'business' ? 'business' : 'personal'

  if (!name) return fail('Tell us what to call you.')
  if (!EMAIL_RE.test(email)) return fail('That email address looks incomplete.')
  if (password.length < 8) return fail('Use at least 8 characters for the password.')
  if (password.length > 200) return fail('That password is too long.')

  const existing = await env.DB.prepare('SELECT id FROM accounts WHERE email = ?')
    .bind(email)
    .first<{ id: string }>()
  if (existing) return fail('An account with that email already exists. Sign in instead.', 409)

  const business = kind === 'business' ? checkBusiness(body.business) : null
  if (kind === 'business' && !business) return fail('Give the business a name.')

  const { salt, hash } = await hashPassword(password)
  const id = `acct_${randomToken(9)}`
  const now = new Date().toISOString()

  await env.DB.prepare(
    `INSERT INTO accounts (id, email, name, kind, provider, salt, password_hash, business, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'email', ?, ?, ?, ?, ?)`,
  )
    .bind(id, email, name, kind, salt, hash, business ? JSON.stringify(business) : null, now, now)
    .run()

  const session = await createSession(env, id)
  const row = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(id).first<AccountRow>()
  return json({ account: publicAccount(row!), ...session }, 201)
}

async function login(request: Request, env: Env) {
  const body = await readJson<{ email?: string; password?: string }>(request)
  if (!body) return fail('That request could not be read.')

  const email = cleanName(body.email, 200).toLowerCase()
  const password = typeof body.password === 'string' ? body.password : ''
  if (!email || !password) return fail('Enter your email and password.')

  const row = await env.DB.prepare('SELECT * FROM accounts WHERE email = ?')
    .bind(email)
    .first<AccountRow>()

  // Same answer for an unknown email and a wrong password, so the form does not
  // reveal which addresses have accounts.
  const generic = 'That email and password do not match an account.'
  if (!row) return fail(generic, 401)
  if (row.provider === 'google') {
    return fail('That account signs in with Google.', 409)
  }
  if (!row.salt || !row.password_hash) return fail(generic, 401)
  const check = await verifyPasswordHash(password, row.salt, row.password_hash)
  if (check === 'legacy') {
    return fail(
      'This account was made before a server change, so its password cannot be checked. Reset it with “Forgot password” or make a new account.',
      409,
    )
  }
  if (check !== 'ok') return fail(generic, 401)

  const session = await createSession(env, row.id)
  return json({ account: publicAccount(row), ...session })
}

async function googleSignIn(request: Request, env: Env) {
  if (!env.GOOGLE_CLIENT_ID) {
    return fail('Google sign-in is not configured on this server yet.', 503)
  }
  const body = await readJson<{ credential?: string; kind?: string; business?: unknown }>(request)
  if (!body?.credential) return fail('Google did not return a sign-in token.')

  const profile = await verifyGoogleIdToken(body.credential, env.GOOGLE_CLIENT_ID)
  if (!profile) return fail('That Google sign-in could not be verified. Try again.', 401)

  const existing = await env.DB.prepare('SELECT * FROM accounts WHERE email = ?')
    .bind(profile.email)
    .first<AccountRow>()

  if (existing) {
    if (existing.provider !== 'google') {
      return fail('That email already has a password account. Sign in with email instead.', 409)
    }
    const session = await createSession(env, existing.id)
    return json({ account: publicAccount(existing), ...session })
  }

  const kind = body.kind === 'business' ? 'business' : 'personal'
  const business = kind === 'business' ? checkBusiness(body.business) : null
  if (kind === 'business' && !business) return fail('Give the business a name.')

  const id = `acct_${randomToken(9)}`
  const now = new Date().toISOString()
  await env.DB.prepare(
    `INSERT INTO accounts (id, email, name, kind, provider, google_sub, avatar_url, business, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'google', ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      profile.email,
      cleanName(profile.name) || profile.email.split('@')[0],
      kind,
      profile.sub,
      profile.picture ?? null,
      business ? JSON.stringify(business) : null,
      now,
      now,
    )
    .run()

  const session = await createSession(env, id)
  const row = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(id).first<AccountRow>()
  return json({ account: publicAccount(row!), ...session }, 201)
}

async function logout(request: Request, env: Env) {
  const header = request.headers.get('authorization') ?? ''
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run()
  }
  return json({ ok: true })
}

async function me(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)
  const book = await env.DB.prepare('SELECT revision, updated_at FROM books WHERE account_id = ?')
    .bind(account.id)
    .first<{ revision: number; updated_at: string }>()
  return json({
    account: publicAccount(account),
    book: book ? { revision: book.revision, updatedAt: book.updated_at } : null,
  })
}

async function getBook(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)
  const row = await env.DB.prepare(
    'SELECT document, revision, updated_at FROM books WHERE account_id = ?',
  )
    .bind(account.id)
    .first<{ document: string; revision: number; updated_at: string }>()
  if (!row) return json({ book: null })
  return json({
    book: JSON.parse(row.document),
    revision: row.revision,
    updatedAt: row.updated_at,
  })
}

async function getBackups(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)
  return json({ backups: await listBackups(env, account.id) })
}

/** Puts a checkpoint back. The current book is snapshotted first, so this is undoable. */
async function restoreBook(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)

  const body = await readJson<{ id?: string }>(request)
  const id = typeof body?.id === 'string' ? body.id : ''
  if (!id) return fail('Choose a backup to restore.')

  const restored = await restoreBackup(env, account.id, id)
  if (!restored) return fail('That backup is no longer there.', 404)

  return json({
    book: restored.book,
    revision: restored.revision,
    message: 'Restored. The book that was replaced is in the list, so this can be undone.',
  })
}

async function putBook(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)

  const body = await readJson<{ book?: unknown; baseRevision?: number }>(request)
  if (!body) return fail('That save was too large or could not be read.', 413)

  const problem = checkBook(body.book)
  if (problem) return fail(problem)

  const document = JSON.stringify(body.book)
  if (document.length > MAX_BOOK_BYTES) return fail('That book is too large to save.', 413)

  const base = Number(body.baseRevision ?? 0)
  const current = await env.DB.prepare('SELECT revision, document, updated_at FROM books WHERE account_id = ?')
    .bind(account.id)
    .first<{ revision: number; document: string; updated_at: string }>()

  // First save, or a save from before this book existed.
  if (!current) {
    if (base > 0) {
      return json({ error: 'This book was cleared on another device.', book: null }, 409)
    }
    const now = new Date().toISOString()
    await env.DB.prepare(
      'INSERT INTO books (account_id, document, revision, updated_at) VALUES (?, ?, 1, ?)',
    )
      .bind(account.id, document, now)
      .run()
    await maybeSnapshot(env, account.id, document, 1)
    return json({ revision: 1, updatedAt: now })
  }

  if (base !== current.revision) {
    return json(
      {
        error: 'This book changed on another device.',
        book: JSON.parse(current.document),
        revision: current.revision,
        updatedAt: current.updated_at,
      },
      409,
    )
  }

  const now = new Date().toISOString()
  const revision = current.revision + 1
  await env.DB.prepare(
    'UPDATE books SET document = ?, revision = ?, updated_at = ? WHERE account_id = ? AND revision = ?',
  )
    .bind(document, revision, now, account.id, current.revision)
    .run()

  // If the conditional update lost a race, report the winner rather than lying.
  const after = await env.DB.prepare('SELECT revision, document, updated_at FROM books WHERE account_id = ?')
    .bind(account.id)
    .first<{ revision: number; document: string; updated_at: string }>()
  if (!after || after.revision !== revision) {
    return json(
      {
        error: 'This book changed on another device.',
        book: after ? JSON.parse(after.document) : null,
        revision: after?.revision ?? 0,
        updatedAt: after?.updated_at ?? now,
      },
      409,
    )
  }
  await maybeSnapshot(env, account.id, document, revision)
  return json({ revision, updatedAt: now })
}

async function patchAccount(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)

  const body = await readJson<{ name?: string; kind?: string; business?: unknown }>(request)
  if (!body) return fail('That request could not be read.')

  const kind = body.kind === 'business' ? 'business' : body.kind === 'personal' ? 'personal' : account.kind
  const business =
    kind === 'business'
      ? checkBusiness(body.business) ?? (account.business ? JSON.parse(account.business) : null)
      : null
  if (kind === 'business' && !business) return fail('Give the business a name.')

  const name = cleanName(body.name) || account.name
  await env.DB.prepare(
    'UPDATE accounts SET name = ?, kind = ?, business = ?, updated_at = ? WHERE id = ?',
  )
    .bind(name, kind, business ? JSON.stringify(business) : null, new Date().toISOString(), account.id)
    .run()

  const row = await env.DB.prepare('SELECT * FROM accounts WHERE id = ?').bind(account.id).first<AccountRow>()
  return json({ account: publicAccount(row!) })
}

async function changePassword(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)
  if (account.provider !== 'email' || !account.salt || !account.password_hash) {
    return fail('This account does not use a password.', 409)
  }

  const body = await readJson<{ currentPassword?: string; newPassword?: string }>(request)
  if (!body) return fail('That request could not be read.')
  const current = typeof body.currentPassword === 'string' ? body.currentPassword : ''
  const next = typeof body.newPassword === 'string' ? body.newPassword : ''
  if (next.length < 8) return fail('Use at least 8 characters for the new password.')

  const check = await verifyPasswordHash(current, account.salt, account.password_hash)
  if (check === 'legacy') {
    return fail(
      'This password predates a server change and cannot be verified. Make a new account, or reset it.',
      409,
    )
  }
  if (check !== 'ok') return fail('That password does not match this account.', 403)

  const { salt, hash } = await hashPassword(next)
  await env.DB.prepare('UPDATE accounts SET salt = ?, password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(salt, hash, new Date().toISOString(), account.id)
    .run()

  // Other sessions should not survive a password change.
  const header = request.headers.get('authorization') ?? ''
  const tokenHash = await sha256Hex(header.slice(7).trim())
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ? AND token_hash != ?')
    .bind(account.id, tokenHash)
    .run()

  return json({ ok: true })
}

/**
 * Deletes the account and everything attached to it.
 *
 * Both app stores require an in-app way to delete an account, so this is not
 * optional. The foreign keys cascade to books and sessions; SQLite needs
 * `PRAGMA foreign_keys` on for that, so the rows are removed explicitly rather
 * than trusting the cascade.
 *
 * A password account has to prove the password first, so a stolen session token
 * cannot wipe someone's ledger. Google accounts prove nothing extra: the token
 * provider already did.
 */
async function deleteAccount(request: Request, env: Env) {
  const account = await sessionAccount(request, env)
  if (!account) return fail('Sign in to continue.', 401)

  if (account.provider === 'email') {
    const body = await readJson<{ password?: string }>(request)
    const password = typeof body?.password === 'string' ? body.password : ''
    if (!password) return fail('Enter your password to delete this account.')
    if (!account.salt || !account.password_hash) return fail('That account cannot be deleted here.', 409)
    const check = await verifyPasswordHash(password, account.salt, account.password_hash)
    if (check === 'legacy') {
      return fail('This password predates a server change and cannot be checked.', 409)
    }
    if (check !== 'ok') return fail('That password does not match this account.', 403)
  }

  await env.DB.prepare('DELETE FROM books WHERE account_id = ?').bind(account.id).run()
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(account.id).run()
  await env.DB.prepare('DELETE FROM resets WHERE account_id = ?').bind(account.id).run()
  await forgetBackups(env, account.id)
  await env.DB.prepare('DELETE FROM accounts WHERE id = ?').bind(account.id).run()

  return json({ ok: true })
}
