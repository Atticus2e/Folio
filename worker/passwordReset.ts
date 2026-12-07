import type { Env } from './index'

/**
 * Password reset.
 *
 * Two steps, because email is the only thing that proves someone owns the
 * address on the account:
 *
 *   POST /api/auth/forgot  { email }        → sends a link, or not
 *   POST /api/auth/reset   { code, password } → sets the new password
 *
 * The code is 32 random bytes, stored only as a SHA-256 hash, single use, and
 * good for an hour. Requesting a reset never reveals whether an address has an
 * account: the reply is the same either way, so the form cannot be used to test
 * addresses.
 */

const RESET_MINUTES = 60
const MIN_PASSWORD = 8

/** Where the link in the email points. Falls back to the deployed host. */
function siteOrigin(request: Request): string {
  const url = new URL(request.url)
  const configured = (request as Request & { headers: Headers }).headers.get('origin')
  if (configured) return configured
  return `${url.protocol}//${url.host}`
}

/**
 * Every other endpoint answers JSON with an `error` field, and the client's
 * request wrapper reads that; a plain-text body would surface as a generic
 * failure and lose the reason.
 */
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })
}

function problem(status: number, error: string) {
  return json({ error }, status)
}

export async function forgotPassword(request: Request, env: Env): Promise<Response> {
  const body = await request.json().catch(() => null as { email?: string } | null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''

  // Same answer whether the address exists, is a Google account, or is unknown.
  const generic = {
    ok: true,
    message: 'If that address has an account, a reset link is on its way.',
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return json(generic)

  const row = await env.DB.prepare('SELECT id, email, name, provider FROM accounts WHERE email = ?')
    .bind(email)
    .first<{ id: string; email: string; name: string; provider: string }>()
  if (!row || row.provider !== 'email') return json(generic)

  const code = base64url(crypto.getRandomValues(new Uint8Array(32)))
  const codeHash = await sha256Hex(code)
  const now = new Date()
  const expires = new Date(now.getTime() + RESET_MINUTES * 60_000)

  // One live reset per account: an old link stops working when a new one is asked for.
  await env.DB.prepare('DELETE FROM resets WHERE account_id = ?').bind(row.id).run()
  await env.DB.prepare(
    'INSERT INTO resets (code_hash, account_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  )
    .bind(codeHash, row.id, now.toISOString(), expires.toISOString())
    .run()

  const link = `${siteOrigin(request)}/#/reset?code=${encodeURIComponent(code)}`
  await deliver(env, row.email, row.name, link)
  return json(generic)
}

/**
 * Sends the link. With RESEND_API_KEY set this is a real email; without it the
 * link is written to the Worker log, which is enough to finish a reset on your
 * own account before a provider is connected. It is never returned in the HTTP
 * response — that would let anyone reset anyone's password.
 */
async function deliver(env: Env, email: string, name: string, link: string) {
  if (!env.RESEND_API_KEY) {
    console.log(`[reset] no mail provider configured; link for ${email}: ${link}`)
    return
  }
  const from = env.MAIL_FROM ?? 'Folio <no-reply@folio.local>'
  const html = `
    <div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;color:#22302b;max-width:520px">
      <h1 style="font-size:20px;margin:0 0 12px">Reset your Folio password</h1>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6">
        Hello ${escapeHtml(name)}. Use the link below to choose a new password. It works once and
        expires in ${RESET_MINUTES} minutes.
      </p>
      <p style="margin:0 0 20px">
        <a href="${link}" style="background:#26473c;color:#fff;padding:10px 16px;border-radius:4px;text-decoration:none;font-size:14px">
          Choose a new password
        </a>
      </p>
      <p style="margin:0;font-size:12px;color:#6b7a74">
        If you did not ask for this, nothing has changed and you can ignore this email.
      </p>
    </div>`
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Reset your Folio password',
      html,
      text: `Reset your Folio password: ${link}\n\nThis link works once and expires in ${RESET_MINUTES} minutes.`,
    }),
  }).catch((error) => {
    console.log(`[reset] send failed: ${String(error)}`)
  })
}

export async function resetPassword(request: Request, env: Env): Promise<Response> {
  const body = await request.json().catch(() => null as { code?: string; password?: string } | null)
  const code = typeof body?.code === 'string' ? body.code : ''
  const password = typeof body?.password === 'string' ? body.password : ''
  if (!code) return problem(400, 'That reset link is missing its code.')
  if (password.length < MIN_PASSWORD) {
    return problem(400, `Use at least ${MIN_PASSWORD} characters for the new password.`)
  }

  const codeHash = await sha256Hex(code)
  const row = await env.DB.prepare(
    "SELECT code_hash, account_id, expires_at FROM resets WHERE code_hash = ? AND used_at IS NULL",
  )
    .bind(codeHash)
    .first<{ code_hash: string; account_id: string; expires_at: string }>()
  if (!row) {
    return problem(400, 'That link has already been used or is not valid. Ask for a new one.')
  }
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return problem(400, 'That link has expired. Ask for a new one.')
  }

  const { salt, hash } = await hashPassword(password)
  const now = new Date().toISOString()
  await env.DB.prepare('UPDATE accounts SET salt = ?, password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(salt, hash, now, row.account_id)
    .run()
  await env.DB.prepare('UPDATE resets SET used_at = ? WHERE code_hash = ?')
    .bind(now, codeHash)
    .run()
  // A reset means the old sessions may be in someone else's hands.
  await env.DB.prepare('DELETE FROM sessions WHERE account_id = ?').bind(row.account_id).run()

  return json({ ok: true, message: 'Password changed. You can sign in now.' })
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c,
  )
}

/* Copied rather than imported: these three are small, and importing them from
 * index.ts would create a cycle (index imports this file). */

function base64url(bytes: Uint8Array) {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function hashPassword(password: string): Promise<{ salt: string; hash: string }> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 },
    key,
    256,
  )
  return {
    salt: base64url(salt),
    hash: `pbkdf2$100000$${base64url(new Uint8Array(bits))}`,
  }
}
