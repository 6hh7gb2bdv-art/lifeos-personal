-- INES-OS shared backend schema.
-- Existing localStorage data remains untouched; sync is additive.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  timezone TEXT NOT NULL DEFAULT 'Europe/Paris'
);

CREATE TABLE IF NOT EXISTS telegram_links (
  account_id TEXT PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  telegram_user_id TEXT NOT NULL UNIQUE,
  telegram_chat_id TEXT NOT NULL UNIQUE,
  linked_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE IF NOT EXISTS sync_items (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('task','habit')),
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','DONE','MISSED','POSTPONED','CANCELLED')),
  scheduled_at TEXT,
  revision INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(account_id, id)
);

CREATE INDEX IF NOT EXISTS idx_sync_items_due
  ON sync_items(status, scheduled_at);

CREATE INDEX IF NOT EXISTS idx_sync_items_account_updated
  ON sync_items(account_id, updated_at);

CREATE TABLE IF NOT EXISTS item_events (
  event_id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  from_status TEXT,
  to_status TEXT,
  revision INTEGER NOT NULL,
  source TEXT NOT NULL CHECK (source IN ('pwa','telegram','system')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  FOREIGN KEY(account_id, item_id) REFERENCES sync_items(account_id, id)
);

CREATE INDEX IF NOT EXISTS idx_item_events_account_created
  ON item_events(account_id, created_at);

CREATE TABLE IF NOT EXISTS telegram_deliveries (
  delivery_key TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  telegram_chat_id TEXT NOT NULL,
  message_id TEXT,
  delivery_type TEXT NOT NULL,
  scheduled_for TEXT NOT NULL,
  sent_at TEXT
);

CREATE TABLE IF NOT EXISTS processed_telegram_updates (
  update_id INTEGER PRIMARY KEY,
  processed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
