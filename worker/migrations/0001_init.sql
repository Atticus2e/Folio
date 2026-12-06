-- Folio cloud accounts.
--
-- One row per account. The password is never stored: the client sends a
-- salted SHA-256 hash, the server salts that again and keeps only the result.
-- A book is one JSON document per account, replaced on save. Keeping it in one
-- column means the whole ledger is written or not written at all.

CREATE TABLE IF NOT EXISTS accounts (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  kind          TEXT NOT NULL CHECK (kind IN ('personal', 'business')),
  provider      TEXT NOT NULL CHECK (provider IN ('email', 'google')),
  -- email accounts only
  salt          TEXT,
  password_hash TEXT,
  -- google accounts only
  google_sub    TEXT,
  avatar_url    TEXT,
  business      TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS accounts_email ON accounts (email);

CREATE TABLE IF NOT EXISTS books (
  account_id  TEXT PRIMARY KEY REFERENCES accounts (id) ON DELETE CASCADE,
  document    TEXT NOT NULL,
  revision    INTEGER NOT NULL DEFAULT 1,
  updated_at  TEXT NOT NULL
);

-- Sessions are opaque bearer tokens. Only their SHA-256 hash is stored, so a
-- database dump does not hand out live logins.
CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS sessions_account ON sessions (account_id);

-- A password reset writes a single-use code; it is stored hashed for the same
-- reason as sessions.
CREATE TABLE IF NOT EXISTS resets (
  code_hash   TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);
