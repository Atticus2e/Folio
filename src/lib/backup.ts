import type { Book } from './types'
import { normalizeSettings, type Settings } from './settings'
import { BACKUP_APP_ID, BRAND } from './brand'
import type { AccountKind, BusinessModel, BusinessProfile } from './accounts'

/**
 * A backup file holds everything needed to move a book to another computer, or
 * to another Folio server entirely.
 *
 * Version 2 adds the account's own details (name, kind, business profile) to the
 * book and settings. Version 1 files — and bare book JSON — still restore, so an
 * older export is never stranded.
 */
export interface BackupAccount {
  name: string
  kind: AccountKind
  business?: BusinessProfile
}

export interface BackupFile {
  app: typeof BACKUP_APP_ID
  version: 2
  exportedAt: string
  account: BackupAccount
  book: Book
  settings: Settings
}

export function makeBackup(book: Book, settings: Settings, account: BackupAccount): BackupFile {
  return {
    app: BACKUP_APP_ID,
    version: 2,
    exportedAt: new Date().toISOString(),
    account,
    book,
    settings,
  }
}

function stamp(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`
}

function fileSlug(name: string) {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'book'
  )
}

/** `folio-studio-alder-2026-12-04.json` — recognizable in a downloads folder. */
export function backupFilename(now = new Date(), name?: string) {
  const label = name ? `-${fileSlug(name)}` : ''
  return `${BRAND.slug}${label}-${stamp(now)}.json`
}

export function downloadBackup(
  book: Book,
  settings: Settings,
  account: BackupAccount,
  now = new Date(),
) {
  const text = JSON.stringify(makeBackup(book, settings, account), null, 2)
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = backupFilename(now, account.business?.name ?? account.name)
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export type ParseResult =
  | { ok: true; book: Book; settings?: Settings; account?: BackupAccount }
  | { ok: false; error: string }

const MODELS: BusinessModel[] = ['services', 'products', 'subscription', 'mixed']

function isBook(value: unknown): value is Book {
  if (!value || typeof value !== 'object') return false
  const b = value as Partial<Book>
  return b.version === 1 && Array.isArray(b.entries) && Array.isArray(b.goals)
}

function cleanAccount(value: unknown): BackupAccount | undefined {
  if (!value || typeof value !== 'object') return undefined
  const a = value as {
    name?: unknown
    kind?: unknown
    business?: {
      name?: unknown
      model?: unknown
      tracksCogs?: unknown
      targetMargin?: unknown
    }
  }
  const name = typeof a.name === 'string' ? a.name.trim().slice(0, 60) : ''
  const kind: AccountKind = a.kind === 'business' ? 'business' : 'personal'

  let business: BusinessProfile | undefined
  if (a.business && typeof a.business === 'object') {
    const businessName =
      typeof a.business.name === 'string' ? a.business.name.trim().slice(0, 60) : ''
    if (businessName) {
      const margin = Number(a.business.targetMargin)
      business = {
        name: businessName,
        model: MODELS.includes(a.business.model as BusinessModel)
          ? (a.business.model as BusinessModel)
          : 'services',
        tracksCogs: Boolean(a.business.tracksCogs),
        targetMargin: Number.isFinite(margin) ? Math.min(90, Math.max(0, Math.round(margin))) : 20,
      }
    }
  }

  // A business file without a business profile cannot rebuild the business views,
  // so treat it as a personal book rather than restoring a broken account.
  if (kind === 'business' && !business) return name ? { name, kind: 'personal' } : undefined
  if (!name && !business) return undefined
  return { name: name || business!.name, kind, business }
}

/**
 * Accepts a full backup, a version 1 backup, or a bare book. Nothing is trusted
 * until it has the shape the rest of the app relies on.
 */
export function parseBackup(text: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return { ok: false, error: 'That file is not valid JSON.' }
  }

  if (!data || typeof data !== 'object') {
    return { ok: false, error: `That file does not look like a ${BRAND.name} backup.` }
  }

  const file = data as Partial<BackupFile> & Partial<Book>
  const book = isBook(file.book) ? file.book : isBook(file) ? (file as Book) : null
  if (!book) {
    return { ok: false, error: 'That backup is missing the book’s entries and goals.' }
  }

  if (!Array.isArray(book.recurring)) book.recurring = []
  if (!book.budgets || typeof book.budgets !== 'object') book.budgets = {}
  if (typeof book.incomeFlex !== 'number') book.incomeFlex = 0
  if (typeof book.openingBalance !== 'number') return { ok: false, error: 'The opening balance is not a number.' }
  if (typeof book.openingMonth !== 'string') return { ok: false, error: 'The opening month is missing.' }

  const settings = file.settings ? normalizeSettings(file.settings) : undefined
  const account = cleanAccount(file.account)

  return { ok: true, book, settings, account }
}
