# INES-OS Telegram backend

Cloudflare Worker API for Telegram and INES-OS PWA synchronization. The
existing static application and its localStorage data remain intact.

## Implemented

- `GET /health`: service and binding configuration status.
- `POST /api/telegram/pairing`: creates a one-time Telegram pairing code and
  returns a random account credential to the PWA.
- `GET /api/sync` and `POST /api/sync`: account-scoped item synchronization.
- Telegram webhook protected by Telegram's secret-token header.
- Telegram commands: `/start`, `/today`, `/habits`, `/progress`, `/help`.
- Telegram item actions: done, not done, postpone to a chosen Paris date/time,
  and cancel.
- Revision checks and event history for Telegram status changes.
- PWA pushes local task/habit changes and polls remote changes every 30 seconds.
- D1 migrations are additive; the original localStorage key and JSON backup
  format are preserved.

## Cloudflare configuration

The Worker uses the D1 binding `DB`, database `ines-os-db`, and the
`Europe/Paris` timezone. Configure the secrets in Cloudflare; never commit
or paste them into source code:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`

The Telegram webhook URL is:

`https://ines-os-api.6hh7gb2bdv.workers.dev/telegram/webhook`

Set Telegram's webhook secret token to the same value as
`TELEGRAM_WEBHOOK_SECRET`.

## Deploy

From the `telegram-backend` directory, apply the new migration and deploy the
Worker:

```sh
npx wrangler d1 migrations apply ines-os-db --remote
npx wrangler deploy
```

If this is the first deployment, apply all pending migrations, not only
`0003_telegram_postpone.sql`. The migration directory is configured in
`wrangler.toml`.

The PWA is deployed separately through its existing Pages deployment. Its
service-worker cache version is incremented whenever the application changes.

## Current limitations

- The PWA still uses localStorage as its local working copy; D1 is the shared
  synchronization layer for the linked account.
- Notifications, the 08:00 summary, 14:00/18:00 reminders, and automatic
  end-of-day closure are not implemented yet.
- A task's existing deadline is currently used as its initial scheduled date;
  the application does not yet expose a separate task time field.
- Habit completion status sync currently applies to the current Paris calendar
  day. More detailed per-day event history and recurrence-aware reporting remain
  to be implemented.

Never commit bot tokens, webhook secrets, or user credentials.
