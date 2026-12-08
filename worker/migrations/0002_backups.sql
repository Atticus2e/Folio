-- Checkpoints of each book, taken automatically on save.
--
-- Restoring needs the current book to survive, so a snapshot is a second copy
-- rather than a version number on the live row.
CREATE TABLE IF NOT EXISTS backups (
  id          TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  document    TEXT NOT NULL,
  revision    INTEGER NOT NULL,
  created_at  TEXT NOT NULL,
  reason      TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS backups_account ON backups (account_id, created_at);
