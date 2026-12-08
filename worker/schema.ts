/**
 * The database schema, applied on demand.
 *
 * Publishing should not need a separate migration command, and a brand-new D1
 * database starts empty. So the first API request creates whatever is missing.
 * Every statement is idempotent, and once a table exists the check costs one
 * lookup on the worker's next cold start.
 *
 * The SQL here must stay in step with `worker/migrations/`.
 */

const SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS accounts (
    id            TEXT PRIMARY KEY,
    email         TEXT NOT NULL UNIQUE,
    name          TEXT NOT NULL,
    kind          TEXT NOT NULL CHECK (kind IN ('personal', 'business')),
    provider      TEXT NOT NULL CHECK (provider IN ('email', 'google')),
    salt          TEXT,
    password_hash TEXT,
    google_sub    TEXT,
    avatar_url    TEXT,
    business      TEXT,
    created_at    TEXT NOT NULL,
    updated_at    TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS accounts_email ON accounts (email)`,
  `CREATE TABLE IF NOT EXISTS books (
    account_id  TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
    document    TEXT NOT NULL,
    revision    INTEGER NOT NULL DEFAULT 1,
    updated_at  TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id)`,
  // Checkpoints of each book. Separate from `books` so reading an old copy never
  // touches the live one.
  `CREATE TABLE IF NOT EXISTS backups (
    id          TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    document    TEXT NOT NULL,
    revision    INTEGER NOT NULL,
    created_at  TEXT NOT NULL,
    reason      TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS backups_account ON backups (account_id, created_at)`,
  `CREATE TABLE IF NOT EXISTS resets (
    code_hash   TEXT PRIMARY KEY,
    account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
    created_at  TEXT NOT NULL,
    expires_at  TEXT NOT NULL,
    used_at     TEXT
  )`,
]

let ready: Promise<void> | null = null

async function migrate(db: D1Database) {
  for (const statement of SCHEMA) {
    await db.prepare(statement).run()
  }
}

/**
 * True when the tables are missing and were just created, so callers can tell
 * "empty account list" from "database was not there".
 */
export function ensureSchema(db: D1Database): Promise<void> {
  if (!ready) {
    ready = (async () => {
      try {
        // Run every statement, not just on a brand-new database. Every statement
        // is `IF NOT EXISTS`, so this is a cheap no-op once the schema is in
        // place — and it means a table added to SCHEMA later (backups, for one)
        // appears on a database that already existed. Checking only for
        // `accounts` silently skipped that, which is how the backups endpoints
        // came to answer 500 on an established database.
        await migrate(db)
      } catch (error) {
        // Do not cache a failure: the next request should try again.
        ready = null
        throw error
      }
    })()
  }
  return ready
}

export { SCHEMA }
