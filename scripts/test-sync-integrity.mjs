import assert from "node:assert/strict";
import { normalizeSyncItem, stableSyncJSON, syncItemDiffers, syncRevisionMatches } from "../telegram-backend/src/sync-integrity.mjs";

const valid = { id: "task-1", type: "task", status: "DONE", payload: { text: "Test", deadline: "2026-12-05" }, scheduledAt: "2026-12-05", baseRevision: 3 };
const parsed = normalizeSyncItem(valid);
assert.equal(parsed.ok, true);
assert.equal(parsed.item.baseRevision, 3);
assert.equal(parsed.item.payloadJSON, '{"deadline":"2026-12-05","text":"Test"}');
assert.equal(stableSyncJSON({ b: 2, a: 1 }), stableSyncJSON({ a: 1, b: 2 }), "object key order must not create false revisions");

for (const invalid of [
  null,
  [],
  { ...valid, id: "" },
  { ...valid, id: "x".repeat(101) },
  { ...valid, type: "goal" },
  { ...valid, status: "UNKNOWN" },
  { ...valid, payload: [] },
  { ...valid, baseRevision: -1 },
  { ...valid, baseRevision: 1.5 },
  { ...valid, scheduledAt: "not-a-date" },
  { ...valid, payload: { text: "x".repeat(33000) } }
]) assert.equal(normalizeSyncItem(invalid).ok, false, "invalid sync payload must be rejected");

const current = { item_type: "task", status: "PENDING", payload_json: '{"text":"A"}', scheduled_at: null, revision: 4 };
assert.equal(syncRevisionMatches(current, 4), true);
assert.equal(syncRevisionMatches(current, 3), false, "stale revisions must conflict");
assert.equal(syncRevisionMatches(null, 0), true, "new records use revision zero");
assert.equal(syncRevisionMatches(null, 1), false, "a missing record cannot accept a stale update");
assert.equal(syncItemDiffers(current, { type: "task", status: "PENDING", payloadJSON: '{"text":"A"}', scheduledAt: null }), false);
assert.equal(syncItemDiffers(current, { type: "task", status: "DONE", payloadJSON: '{"text":"A"}', scheduledAt: null }), true);

console.log("Sync integrity tests passed: validation, canonical payloads, revisions and conflict detection.");
