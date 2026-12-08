/**
 * The browser's side of the Folio API.
 *
 * Accounts and books live in D1 behind `/api`. This module owns the session
 * token, the typed request wrapper and the small cache that lets the app open
 * and show figures before the network answers.
 *
 * The token is kept in localStorage because the app has no server-rendered
 * session and must survive a reload. It is a bearer token with a 30-day life
 * and can be revoked by signing out.
 */

import type { Account, BusinessProfile } from './accounts'
import type { Book } from './types'

const TOKEN_KEY = 'folio.session.v1'
const ACCOUNT_KEY = 'folio.account.v1'

/**
 * Native builds load from a bundled `capacitor://localhost` page, so relative
 * requests have no server to reach. Set VITE_API_URL at build time to the
 * deployed Worker origin; the web build defaults to same-origin.
 */
const API_BASE = (import.meta.env?.VITE_API_URL as string | undefined)?.replace(/\/+$/, '') ?? ''

export class ApiError extends Error {
  status: number
  /** Parsed response body, so a 409 can carry the server's copy of the book. */
  payload: unknown
  constructor(message: string, status: number, payload: unknown = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.payload = payload
  }
}

export function sessionToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveSession(token: string, account: Account) {
  try {
    localStorage.setItem(TOKEN_KEY, token)
    localStorage.setItem(ACCOUNT_KEY, JSON.stringify(account))
  } catch {
    /* private mode: the session lasts until reload */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(ACCOUNT_KEY)
  } catch {
    /* nothing to clear */
  }
}

export function cachedAccount(): Account | null {
  try {
    const raw = localStorage.getItem(ACCOUNT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Account
    return parsed && typeof parsed.id === 'string' ? parsed : null
  } catch {
    return null
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; token?: string; keepalive?: boolean } = {},
): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers: {
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      keepalive: options.keepalive,
    })
  } catch {
    throw new ApiError('No connection to the Folio server.', 0)
  }

  let payload: unknown = null
  try {
    payload = await response.json()
  } catch {
    /* empty body */
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : 'The server could not finish that.'
    throw new ApiError(message, response.status, payload)
  }

  return payload as T
}

/* ---------- accounts ---------- */

export interface Session {
  token: string
  expiresAt: string
  account: Account
}

export const api = {
  config: () =>
    request<{ google: boolean; googleClientId: string; country: string | null }>('/api/config'),

  signUp: (input: {
    name: string
    email: string
    password: string
    kind: Account['kind']
    business?: BusinessProfile
  }) => request<Session>('/api/auth/signup', { method: 'POST', body: input }),

  signIn: (email: string, password: string) =>
    request<Session>('/api/auth/login', { method: 'POST', body: { email, password } }),

  /** Always succeeds, whether or not the address has an account. */
  forgotPassword: (email: string) =>
    request<{ ok: true; message: string }>('/api/auth/forgot', {
      method: 'POST',
      body: { email },
    }),

  resetPassword: (code: string, password: string) =>
    request<{ ok: true; message: string }>('/api/auth/reset', {
      method: 'POST',
      body: { code, password },
    }),

  google: (credential: string, input: { kind: Account['kind']; business?: BusinessProfile }) =>
    request<Session>('/api/auth/google', {
      method: 'POST',
      body: { credential, ...input },
    }),

  signOut: (token: string) =>
    request<{ ok: true }>('/api/auth/logout', { method: 'POST', token }),

  me: (token: string) =>
    request<{
      account: Account
      book: { revision: number; updatedAt: string } | null
    }>('/api/me', { token }),

  getBook: (token: string) =>
    request<{ book: Book | null; revision: number; updatedAt: string }>('/api/book', { token }),

  putBook: (token: string, book: Book, baseRevision: number, keepalive = false) =>
    request<{ revision: number; updatedAt: string }>('/api/book', {
      method: 'PUT',
      token,
      body: { book, baseRevision },
      keepalive,
    }),

  updateAccount: (
    token: string,
    patch: { name?: string; kind?: Account['kind']; business?: BusinessProfile },
  ) => request<{ account: Account }>('/api/account', { method: 'PATCH', token, body: patch }),

  changePassword: (token: string, currentPassword: string, newPassword: string) =>
    request<{ ok: true }>('/api/account/password', {
      method: 'POST',
      token,
      body: { currentPassword, newPassword },
    }),

  /** Automatic checkpoints of this book, newest first. */
  backups: (token: string) => request<{ backups: ServerBackup[] }>('/api/backups', { token }),

  /** Puts one checkpoint back. The server snapshots the current book first. */
  restoreBackup: (token: string, id: string) =>
    request<{ book: Book; revision: number; message: string }>('/api/backups/restore', {
      method: 'POST',
      token,
      body: { id },
    }),

  /** Deletes the account and every book on the server. Cannot be undone. */
  deleteAccount: (token: string, password?: string) =>
    request<{ ok: true }>('/api/account', { method: 'DELETE', token, body: { password } }),
}

/** One checkpoint, as listed in Settings. The document itself stays on the server. */
export interface ServerBackup {
  id: string
  revision: number
  createdAt: string
  reason: string
  bytes: number
}

/** A conflict body from PUT /api/book: the server's copy wins until you choose. */
export interface BookConflict {
  error: string
  book: Book | null
  revision: number
  updatedAt: string
}
