# Phase 4 — scheduled Telegram notifications

## Existing scheduler retained

- Cloudflare Cron runs every five minutes.
- All scheduled times are interpreted in `Europe/Paris`.
- Morning summary: 08:00.
- Global pending-item reminders: 14:00 and 18:00 (maximum two).
- Individual task and grouped habit reminders: configured local time, matched to a five-minute slot.
- D1 delivery reservations prevent duplicate sends across repeated Cron invocations and support recovery of stale reservations.

## Phase 4 completion

- Evening report: 21:00, once per account and Paris calendar day.
- Report totals distinguish DONE, MISSED, POSTPONED and PENDING for today's scheduled tasks and habits.
- Remaining pending/postponed items include direct links to INES-OS.
- Cancelled and unknown item types are excluded.
- The report uses the same durable delivery reservation mechanism as the other notifications.
- The obsolete 23:55 generic closure message is removed; it was not the approved 21:00 report.

## Validation

Run:

```sh
node --check telegram-backend/src/index.js
node scripts/test-notifications.mjs
node scripts/test-sync-integrity.mjs
```

Also run the full Application Checks workflow and verify delivery in Telegram after the Worker deployment.
