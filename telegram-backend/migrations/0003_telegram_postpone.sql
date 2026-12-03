PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS telegram_pending_actions (
  chat_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  expected_revision INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY(account_id, item_id) REFERENCES sync_items(account_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_telegram_pending_expiry
  ON telegram_pending_actions(expires_at);
