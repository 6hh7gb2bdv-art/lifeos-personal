-- Recover notification reservations left behind by interrupted Worker executions.
ALTER TABLE telegram_deliveries ADD COLUMN reserved_at TEXT;

CREATE INDEX IF NOT EXISTS idx_telegram_deliveries_unsent
  ON telegram_deliveries(sent_at, reserved_at);
