# INES-OS Telegram backend

Independent Cloudflare Worker API. It does not replace or modify the existing
static application Worker.

## Current scope

- Health endpoint: `GET /health`
- Telegram webhook endpoint with Telegram's secret-token header check
- Initial D1 schema for account links, synchronized items, event history,
  notification delivery idempotency, and processed Telegram update IDs
- Five-minute Cron Trigger placeholder; notification execution is not enabled

## Before deployment

1. Create a Cloudflare D1 database named `ines-os-db`.
2. Replace `REPLACE_WITH_D1_DATABASE_ID` in `wrangler.toml` with its ID.
3. Apply the migration with Wrangler.
4. Configure secrets `TELEGRAM_BOT_TOKEN` and
   `TELEGRAM_WEBHOOK_SECRET` with Wrangler or the Cloudflare dashboard.
5. Deploy this Worker as a separate service named `ines-os-api`.
6. Configure Telegram's webhook only after the account-linking and update
   processing endpoints are implemented.

Never commit bot tokens, webhook secrets, or user credentials.

## Data compatibility

The existing INES-OS localStorage key and JSON backup format remain the
client-side source until a deliberate, versioned synchronization rollout.
This migration is additive and does not migrate or delete local data.
