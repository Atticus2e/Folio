/**
 * Account shapes and the Google identity shortcut.
 *
 * Accounts now live on the Folio server (see worker/index.ts), so this module is
 * only the shared vocabulary: what an account looks like, what kind of book it
 * keeps, and how a Google ID token is read for display.
 *
 * Passwords and hashes are never kept here. The browser holds a bearer token
 * and nothing else.
 */

export type AccountKind = 'personal' | 'business'
export type BusinessModel = 'services' | 'products' | 'subscription' | 'mixed'

export interface BusinessProfile {
  name: string
  model: BusinessModel
  tracksCogs: boolean
  /** Target net profit margin, percent of revenue. */
  targetMargin: number
}

export interface Account {
  id: string
  name: string
  email: string
  kind: AccountKind
  provider: 'email' | 'google'
  createdAt: string
  avatarUrl?: string
  business?: BusinessProfile
}

export const BUSINESS_MODELS: { value: BusinessModel; label: string; hint: string }[] = [
  { value: 'services', label: 'Services', hint: 'Client work, retainers, consulting' },
  { value: 'products', label: 'Products', hint: 'Physical or digital goods' },
  { value: 'subscription', label: 'Subscriptions', hint: 'Recurring plans or memberships' },
  { value: 'mixed', label: 'A mix', hint: 'More than one of the above' },
]

export function accountLabel(account: Account | null, fallback = 'Our household') {
  if (!account) return fallback
  if (account.kind === 'business') return account.business?.name?.trim() || account.name
  return account.name || fallback
}

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase()
}

/** Decode the payload of a Google ID token. Display fields only, never trusted. */
export function decodeGoogleCredential(credential: string): {
  email: string
  name: string
  picture?: string
} | null {
  try {
    const payload = credential.split('.')[1]
    if (!payload) return null
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/')
    const json = decodeURIComponent(
      atob(normalized)
        .split('')
        .map((c) => `%${c.charCodeAt(0).toString(16).padStart(2, '0')}`)
        .join(''),
    )
    const data = JSON.parse(json) as { email?: string; name?: string; picture?: string }
    if (!data.email) return null
    return { email: data.email, name: data.name ?? data.email.split('@')[0], picture: data.picture }
  } catch {
    return null
  }
}

