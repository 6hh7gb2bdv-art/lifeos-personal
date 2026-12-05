# INES-OS Telegram backend

Cloudflare Worker API for Telegram and INES-OS PWA synchronization. The
existing static application and its localStorage data remain intact.

## Implemented

- `GET /health`: service and binding configuration status.
- `POST /api/telegram/pairing`: one-time pairing code and random account
  credential for the PWA.
- `GET /api/sync` and `POST /api/sync`: Telegram-linked item synchronization.
- `POST /api/account/register` and `POST /api/account/login`: username/password accounts without email.
- `POST /api/account/logout`: revokes only the active user session.
- `GET /api/account/sync` and `PUT /api/account/sync`: bidirectional full-state synchronization for the signed-in user.
- `POST /api/account/sync/beacon`: best-effort iOS/browser background write when a small payload can be sent with `sendBeacon`.
- Account passwords use Web Crypto PBKDF2-HMAC-SHA-256 with 100,000 iterations and a random per-user salt. Session tokens are random and slide forward by 365 days after a successful synchronization.
- The full user JSON is limited to 2,000,000 UTF-8 bytes to stay within D1's row-size ceiling.
- Telegram webhook protected by Telegram's secret-token header.
- Telegram commands: `/start`, `/today`, `/habits`, `/progress`, `/help`.
- Telegram actions: done, not done, postpone to a chosen Paris date/time,
  and cancel.
- Revision checks and event history for Telegram status changes.
- Revision-checked PWA writes reject stale local snapshots, preventing them from overwriting newer Telegram changes.
- Telegram callback transitions use guarded revisions; event history is recorded only when the transition is persisted.
- Webhook update IDs are claimed atomically to prevent concurrent duplicate processing; failed updates release the claim for retry.
- ISO timestamps with UTC offsets are converted to `Europe/Paris` before scheduler matching; offset-free app timestamps remain Paris wall-clock values.
- PWA pushes local task/habit changes and polls remote changes every 30 seconds.
- Five-minute Cron scheduler using the `Europe/Paris` timezone:
  - 08:00: morning summary of today's actions and habits.
  - At each item's planned time: individual task reminder and grouped habit
    reminder for habits sharing a five-minute slot.
  - 14:00 and 18:00: global reminders of remaining pending items (two reminders maximum).
  - 21:00: daily report with completed, missed, postponed and pending task/habit counts, plus direct links to remaining items.
- Delivery keys in D1 prevent the same scheduled notification from being sent
  twice by repeated Cron invocations; stale unsent reservations can be reclaimed
  after two minutes if a Worker execution is interrupted.
- Additive D1 migrations; the original localStorage key and JSON backup format
  are preserved. Apply migrations `0001` through `0004` in order.
- The account tables `users` and `sessions` are initialized automatically with
  idempotent `CREATE TABLE IF NOT EXISTS` statements, once per Worker isolate.
  No separate SQL command or additional migration is required for account auth.
- The PWA keeps localStorage as its source of truth while offline, records a local
  modification timestamp, and reconciles the complete state against the account
  timestamp on startup and reconnection. Changes are pushed 1.5 seconds after
  local saves; background delivery uses keepalive/Beacon on a best-effort basis.

## Cloudflare configuration

The Worker uses D1 binding `DB`, database `ines-os-db`, and the
`Europe/Paris` timezone. Configure these secrets in Cloudflare; never commit
or paste them into source code:

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_WEBHOOK_SECRET`

Webhook URL:

`https://ines-os-api.6hh7gb2bdv.workers.dev/telegram/webhook`

The Telegram webhook secret must match `TELEGRAM_WEBHOOK_SECRET`.

## Deploy

From `telegram-backend`, apply all pending D1 migrations and deploy:

```sh
npx wrangler d1 migrations apply ines-os-db --remote
npx wrangler deploy
```

The PWA is deployed separately through its existing Pages deployment.

## Operational notes and limitations

- The PWA still uses localStorage as its local working copy. When signed in,
  D1 stores a second, account-scoped copy of the complete application state.
  Logging out revokes the session and leaves the local copy untouched.
- The older Telegram pairing credential and item-level Telegram sync are
  independent of the new username/password account token.
- Task entries currently have a date deadline rather than a dedicated time.
  Date-only task deadlines are scheduled at 09:00 Paris time by the Worker.
- Habit reminders use the habit's configured HH:mm time; habits without a
  configured time default to 09:00 Paris so daily closure does not mark them
  missed before their reminder.
- The scheduler processes each five-minute slot. Notification delivery can
  therefore occur within the Cron interval, not necessarily at the exact second.
- Daily reports include non-cancelled task/habit records scheduled for the Paris calendar day; unscheduled tasks are not counted as daily items.
- Habit synchronization now creates a separate record for each habit and
  Paris calendar day. Telegram lists and reminder processing use the current
  day's record, while the PWA retains its own per-day completion logs.
- Long-term habit analytics still rely on the PWA's local history; D1 event
  history is not yet a complete replacement for that local history.
- Cloudflare deployment and production delivery must be verified after the
  migrations and Worker have been deployed.

Never commit bot tokens, webhook secrets, or user credentials.
