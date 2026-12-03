-- One-time Telegram pairing codes. Codes are stored only as SHA-256 hashes.
CREATE TABLE IF NOT EXISTS telegram_pairing_codes (
  code_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  consumed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX IF NOT EXISTS idx_telegram_pairing_expiry
  ON telegram_pairing_codes(expires_at, consumed_at);
