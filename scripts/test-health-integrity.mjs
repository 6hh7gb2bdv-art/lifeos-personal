import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8") + "\n" + readFileSync("mobile-app/app.js", "utf8");
const helperMatch = html.match(/function healthStableValue\(value\)[\s\S]*?(?=function renderHealthGoals\(\)\s*\{)/);
assert.ok(helperMatch, "health integrity helpers must exist");

const data = { progression: { xp: 0, events: [] } };
const events = [];
const health = new Function("data", "logXP", helperMatch[0] + `
  return {
    normalizeHealthRecords,
    normalizeHealthData,
    healthGoalDirection,
    healthGoalDirectionMatches,
    healthGoalIsAchieved,
    healthGoalProgress,
    healthGoalAppliedXP,
    healthGoalReconcileXP,
    healthGoalRevokeXP
  };
`)(data, (type, amount, reason) => events.push({ type, amount, reason }));

const duplicateA = { date: "2026-12-01", steps: 8000, sleepHours: 7.5, importedAt: 100 };
const duplicateB = { sleepHours: 7.5, steps: 8000, date: "2026-12-01", importedAt: 200 };
const distinctSameDay = { date: "2026-12-01", steps: 9200, sleepHours: 7.5, importedAt: 300 };
const laterDay = { date: "2026-12-02", steps: 8000, sleepHours: 7.5, importedAt: 400 };

const normalized = health.normalizeHealthRecords([duplicateA, duplicateB, distinctSameDay, laterDay]);
assert.equal(normalized.length, 3, "identical records must deduplicate despite key order/import time");
assert.equal(normalized[0], duplicateA, "the first copy and its provenance must be retained");
assert.equal(normalized[1], distinctSameDay, "different measurements on the same day must survive");
assert.equal(normalized[2], laterDay, "records must remain chronologically ordered");

const state = {
  health: [duplicateA, duplicateB, distinctSameDay],
  healthGoals: [
    { id: "legacy-down", start: 100, current: 85, target: 70, history: [] },
    { id: "legacy-up", start: 10, current: 15, target: 20 },
    { id: "already-directed", direction: "decrease", start: 50, current: 40, target: 30, history: [] }
  ],
  healthTrackers: []
};
assert.equal(health.normalizeHealthData(state), true, "legacy health state must migrate");
assert.equal(state.health.length, 2, "startup migration must remove exact duplicate imports");
assert.equal(state.healthGoals[0].direction, "decrease", "legacy lower-target goals must infer decreasing direction");
assert.equal(state.healthGoals[1].direction, "increase", "legacy higher-target goals must infer increasing direction");
assert.deepEqual(state.healthGoals[1].history, [], "missing goal history must be initialized");
const snapshot = JSON.stringify(state);
assert.equal(health.normalizeHealthData(state), false, "health migration must be idempotent");
assert.equal(JSON.stringify(state), snapshot, "second migration must not mutate health data");

assert.equal(health.healthGoalProgress({ direction: "increase", start: 10, current: 15, target: 20 }), 50);
assert.equal(health.healthGoalProgress({ direction: "decrease", start: 100, current: 85, target: 70 }), 50);
assert.equal(health.healthGoalProgress({ direction: "decrease", start: 100, current: 110, target: 70 }), 0);
assert.equal(health.healthGoalProgress({ direction: "decrease", start: null, current: 85, target: 70 }), null);
assert.equal(health.healthGoalProgress({ direction: "increase", start: null, current: 5, target: 10 }), 50);
assert.equal(health.healthGoalIsAchieved({ direction: "decrease", current: 70, target: 70 }), true);
assert.equal(health.healthGoalIsAchieved({ direction: "decrease", current: 71, target: 70 }), false);
assert.equal(health.healthGoalIsAchieved({ direction: "increase", current: 20, target: 20 }), true);
assert.equal(health.healthGoalIsAchieved({ direction: "increase", current: 19, target: 20 }), false);
assert.equal(health.healthGoalDirectionMatches({ direction: "decrease", start: 100, target: 70 }), true);
assert.equal(health.healthGoalDirectionMatches({ direction: "decrease", start: 70, target: 100 }), false);
assert.equal(health.healthGoalIsAchieved({ direction: "decrease", start: 70, current: 60, target: 100 }), false, "an inconsistent direction must not complete a goal");
assert.equal(health.healthGoalIsAchieved({ direction: "increase", current: null, target: 20 }), false);

const goal = { name: "Course", direction: "increase", start: 0, current: 10, target: 10 };
assert.equal(health.healthGoalReconcileXP(goal, "test"), 60, "first attainment must award 60 XP");
assert.equal(data.progression.xp, 60);
assert.equal(goal.xpAwarded, true);
assert.equal(health.healthGoalReconcileXP(goal, "test"), 0, "repeated reconciliation must not duplicate XP");
goal.current = 5;
assert.equal(health.healthGoalReconcileXP(goal, "retroactive correction"), -60, "a correction below target must reverse applied XP");
assert.equal(data.progression.xp, 0);
assert.equal(goal.xpAwardedAmount, 0);
assert.equal(goal.xpAwardReversed, true);
goal.current = 10;
assert.equal(health.healthGoalReconcileXP(goal, "test"), 0, "a previously reversed award must not be farmed by crossing the target again");
assert.equal(data.progression.xp, 0);

const legacyAward = { name: "Legacy", direction: "increase", current: 5, target: 10, xpAwarded: true };
data.progression.xp = 60;
assert.equal(health.healthGoalAppliedXP(legacyAward), 60, "legacy awarded goals without an amount retain the historical 60 XP value");
assert.equal(health.healthGoalReconcileXP(legacyAward, "legacy correction"), -60);
assert.equal(data.progression.xp, 0);

const deletable = { name: "À supprimer", xpAwarded: true, xpAwardedAmount: 60 };
data.progression.xp = 60;
assert.equal(health.healthGoalRevokeXP(deletable, "delete"), 60);
assert.equal(health.healthGoalRevokeXP(deletable, "delete twice"), 0, "deletion reconciliation must not reverse XP twice");
assert.equal(data.progression.xp, 0);
assert.ok(events.some(event => event.type === "gain"));
assert.ok(events.some(event => event.type === "loss"));

assert.match(html, /normalizeHealthData\(data\)/, "local startup must normalize health data");
assert.match(html, /normalizeHealthData\(state\)/, "cloud snapshots must normalize health data");
assert.match(html, /normalizeHealthData\(restored\)/, "backup restoration must normalize health data");
assert.match(html, /normalizeHealthRecords\(\[\.\.\.base,\.\.\.valid\.map/, "imports must merge through deterministic deduplication");
assert.match(html, /healthGoalReconcileXP\(g,/, "measurement and goal corrections must reconcile XP");
assert.match(html, /healthGoalRevokeXP\(g,/, "goal deletion must revoke still-applied XP");
assert.match(html, /id="healthGoalDirection"/, "new goals must expose an explicit progression direction");

console.log("Health integrity tests passed: import deduplication, migration, directional progress, XP reconciliation and deletion.");
