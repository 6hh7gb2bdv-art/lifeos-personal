# Synchronisation bidirectionnelle — protocole technique livré

> Ce document décrit le socle technique de synchronisation déjà intégré. Il ne définit pas la Phase 3 fonctionnelle de la feuille de route actuelle, qui porte sur le Calendrier.


## Scope

Synchronize task and habit completion state between the INES-OS PWA and the shared D1 item store. The full account snapshot API remains separate: this protocol only owns the task/habit projections used by Telegram and scheduled notifications.

## Protocol

- `GET /api/sync` returns the account's canonical items, including `revision` and `updatedAt`.
- `POST /api/sync` accepts up to 500 item mutations. Each mutation includes `baseRevision`.
- `baseRevision: 0` means create-only. Existing records are never overwritten by a create request.
- An update is accepted only when the stored revision equals `baseRevision`. Successful changes increment the revision exactly once.
- A no-op with the current revision does not create a new revision or event.
- A stale write returns HTTP 409 with per-item conflicts, successfully applied IDs, and the canonical remote item set.
- Every successful create/update is recorded in `item_events` with source `pwa`.
- Payloads are canonicalized before comparison; item IDs, types, statuses, dates and payload sizes are validated.
- `CANCELLED` is a retained tombstone status. Missing items in a client batch are never interpreted as deletions.

## PWA reconciliation

- The PWA persists the last acknowledged revision per item.
- On sync, it reads canonical remote state before proposing writes.
- A first-seen remote item is applied locally rather than overwritten by an unversioned local snapshot.
- Local changes are submitted only against the revision previously acknowledged by that client.
- On conflict, the local account snapshot is preserved through the existing exportable conflict-backup mechanism before canonical remote task/habit completion is applied.
- The PWA reads the server again after writes and stores the resulting authoritative revisions.
- Task and habit identities remain stable; habit completions are keyed by habit ID and Paris calendar day.
- XP remains an INES-OS responsibility and is not awarded by the synchronization transport.

## Data safety properties

1. A stale client cannot silently replace a newer item.
2. A create cannot overwrite an existing item ID.
3. A missing item in a request cannot delete remote data.
4. Conflicting local state is exported before the remote completion projection is applied.
5. The full account snapshot and its existing restore-point workflow are not replaced by this item-level protocol.

## Validation

Run:

```sh
node --check telegram-backend/src/index.js
node scripts/check-inline-scripts.mjs
node scripts/test-sync-integrity.mjs
node scripts/test-data-integrity.mjs
node scripts/test-finance-integrity.mjs
node scripts/test-health-integrity.mjs
node scripts/test-journal-integrity.mjs
```

The phase is not considered complete until CI and the PWA/Telegram functional checks pass.
