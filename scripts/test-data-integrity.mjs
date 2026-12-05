import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8");
const match = html.match(/function normalizeBackupPayload\(payload\)\s*\{[\s\S]*?\n\}/);
assert.ok(match, "normalizeBackupPayload must exist in the application source");
const normalizeBackupPayload = new Function(`${match[0]}; return normalizeBackupPayload;`)();

const complete = {
  tasks: [{ id: "task-1" }],
  goals: [],
  healthRoutines: { sleep: { target: 8 } },
  healthRoutineLogs: { "2026-12-04": ["sleep"] },
  attributeHistory: [{ id: "attribute-1", points: 12 }],
  attributeHistoryInitialized: true,
  finance: { transactions: [{ id: "tx-1" }], savings: [], completedSavings: [] },
  progression: { xp: 123, events: [{ id: "xp-1" }] },
  futureModule: { retained: true }
};
const restored = normalizeBackupPayload(complete);
for (const key of ["tasks", "healthRoutines", "healthRoutineLogs", "attributeHistory", "attributeHistoryInitialized", "finance", "progression", "futureModule"]) {\n  assert.deepEqual(restored[key], complete[key], `field ${key} must survive restoration`);\n}
assert.notEqual(restored, complete, "restoration must produce an independent object");
assert.notEqual(restored.tasks, complete.tasks, "nested arrays must be cloned");

const legacy = normalizeBackupPayload({ tasks: [{ id: "legacy" }], goals: [] });
assert.deepEqual(legacy.tasks, [{ id: "legacy" }]);
for (const key of ["completedGoals", "habits", "notes", "health", "healthGoals", "healthTrackers", "attributeHistory"]) {
  assert.deepEqual(legacy[key], [], `legacy backup should default ${key}`);
}
assert.deepEqual(legacy.healthRoutines, {});
assert.deepEqual(legacy.healthRoutineLogs, {});
assert.deepEqual(legacy.finance, { transactions: [], savings: [], completedSavings: [] });
assert.deepEqual(legacy.progression.events, []);
assert.equal(legacy.progression.xp, 0);

for (const invalid of [
  null,
  [],
  { tasks: "not-an-array" },
  { attributeHistory: {} },
  { finance: [] },
  { finance: { transactions: {} } },
  { progression: [] },
  { progression: { events: {} } },
  { healthRoutines: [] },
  { healthRoutineLogs: [] }
]) {
  assert.throws(() => normalizeBackupPayload(invalid), "invalid backup structures must be rejected");
}

console.log("Data integrity tests passed: backup preservation, legacy defaults, and invalid-shape rejection.");
