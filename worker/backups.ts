import type { Env } from './index'

/**
 * Automatic snapshots of a book.
 *
 * The risk this covers is not a dead disk — Cloudflare already replicates D1.
 * It is a save that should not have happened: a bad CSV import, a Settings
 * reset, a stray delete, or a sync that replaced one device's book with
 * another's. Export is the escape hatch for leaving; this is the undo button for
 * staying.
 *
 * A checkpoint is taken on save, but at most one every few hours, so a week of
 * typing becomes a handful of points to go back to rather than hundreds. The
 * newest `KEEP` are kept and older ones fall off. Restoring takes a safety copy
 * first, so a restore can itself be undone.
 *
 * Kept inside D1 rather than an R2 bucket so it needs no extra setup. A copy in
 * separate storage protects against losing the database itself; that needs a
 * bucket and is a separate step.
 */

const SNAPSHOT_EVERY_HOURS = 6
const KEEP = 12

/**
 * A book with nothing in it is not worth a checkpoint. Every account saves an
 * empty book once at signup; keeping that would make the only thing available to
 * restore a blank page, and the oldest entry would always be meaningless.
 */
function isEmptyBook(document: string): boolean {
  try {
    const book = JSON.parse(document) as Record<string, unknown>
    const list = (key: string) => (Array.isArray(book[key]) ? (book[key] as unknown[]).length : 0)
    const budgets = book.budgets && typeof book.budgets === 'object' ? Object.keys(book.budgets) : []
    return list('entries') + list('recurring') + list('goals') + budgets.length === 0
  } catch {
    return false
  }
}

function snapshotId() {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  const rand = [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 8)
  return `bk_${Date.now().toString(36)}${rand}`
}

async function writeSnapshot(
  env: Env,
  accountId: string,
  document: string,
  revision: number,
  reason: string,
) {
  await env.DB.prepare(
    'INSERT INTO backups (id, account_id, document, revision, created_at, reason) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(snapshotId(), accountId, document, revision, new Date().toISOString(), reason)
    .run()

  await env.DB.prepare(
    `DELETE FROM backups WHERE account_id = ? AND id NOT IN (
       SELECT id FROM backups WHERE account_id = ? ORDER BY created_at DESC LIMIT ?
     )`,
  )
    .bind(accountId, accountId, KEEP)
    .run()
}

/**
 * Called after a successful save. Skips the write when the document is unchanged
 * or a checkpoint was taken recently. Never throws: a book that saved must not be
 * reported as failed because its backup was not.
 */
export async function maybeSnapshot(
  env: Env,
  accountId: string,
  document: string,
  revision: number,
) {
  try {
    // An empty book has nothing to lose; see isEmptyBook. A "before-restore"
    // safety copy is written directly and is not subject to this.
    if (isEmptyBook(document)) return

    const latest = await env.DB.prepare(
      'SELECT created_at, document FROM backups WHERE account_id = ? ORDER BY created_at DESC LIMIT 1',
    )
      .bind(accountId)
      .first<{ created_at: string; document: string }>()

    if (latest) {
      if (latest.document === document) return
      const age = Date.now() - new Date(latest.created_at).getTime()
      if (age < SNAPSHOT_EVERY_HOURS * 3_600_000) return
    }

    await writeSnapshot(env, accountId, document, revision, 'save')
  } catch (error) {
    console.error('folio snapshot failed', error)
  }
}

export interface BackupSummary {
  id: string
  revision: number
  createdAt: string
  reason: string
  bytes: number
}

/** Enough to choose a checkpoint; the documents themselves stay on the server. */
export async function listBackups(env: Env, accountId: string): Promise<BackupSummary[]> {
  const result = await env.DB.prepare(
    `SELECT id, revision, created_at, reason, length(document) AS bytes
       FROM backups WHERE account_id = ? ORDER BY created_at DESC LIMIT ?`,
  )
    .bind(accountId, KEEP)
    .all<BackupSummary & { created_at: string }>()

  return (result.results ?? []).map((row) => ({
    id: row.id,
    revision: row.revision,
    createdAt: row.created_at,
    reason: row.reason,
    bytes: row.bytes,
  }))
}

/**
 * Puts a checkpoint back as the live book.
 *
 * The revision keeps climbing rather than resetting, so a device still holding an
 * old revision gets a conflict on its next save instead of quietly overwriting
 * the restored book.
 */
export async function restoreBackup(
  env: Env,
  accountId: string,
  id: string,
): Promise<{ book: unknown; revision: number } | null> {
  const backup = await env.DB.prepare(
    'SELECT document, revision FROM backups WHERE account_id = ? AND id = ?',
  )
    .bind(accountId, id)
    .first<{ document: string; revision: number }>()
  if (!backup) return null

  const current = await env.DB.prepare('SELECT document, revision FROM books WHERE account_id = ?')
    .bind(accountId)
    .first<{ document: string; revision: number }>()

  if (current) {
    try {
      await writeSnapshot(env, accountId, current.document, current.revision, 'before-restore')
    } catch (error) {
      console.error('folio pre-restore snapshot failed', error)
    }
  }

  const revision = (current?.revision ?? 0) + 1
  const now = new Date().toISOString()

  if (current) {
    await env.DB.prepare(
      'UPDATE books SET document = ?, revision = ?, updated_at = ? WHERE account_id = ?',
    )
      .bind(backup.document, revision, now, accountId)
      .run()
  } else {
    await env.DB.prepare(
      'INSERT INTO books (account_id, document, revision, updated_at) VALUES (?, ?, ?, ?)',
    )
      .bind(accountId, backup.document, revision, now)
      .run()
  }

  return { book: JSON.parse(backup.document), revision }
}

/** Removes every checkpoint for an account, used when the account is deleted. */
export async function forgetBackups(env: Env, accountId: string) {
  await env.DB.prepare('DELETE FROM backups WHERE account_id = ?').bind(accountId).run()
}
