import assert from "node:assert/strict";
import { buildEveningReport } from "../telegram-backend/src/notifications.mjs";

const items = [
  { id: "a1", item_type: "task", status: "DONE", payload: { text: "Action terminée" } },
  { id: "a2", item_type: "task", status: "PENDING", payload: { text: "Action en attente" } },
  { id: "a3", item_type: "task", status: "MISSED", payload: { text: "Action non réalisée" } },
  { id: "h1", item_type: "habit", status: "DONE", payload: { name: "Lecture" } },
  { id: "h2", item_type: "habit", status: "POSTPONED", payload: { name: "Sport" } },
  { id: "x1", item_type: "habit", status: "CANCELLED", payload: { name: "Annulée" } },
  { id: "x2", item_type: "other", status: "DONE", payload: { name: "Type inconnu" } }
];

const report = buildEveningReport(items, "2026-12-05");
assert.match(report.text, /BILAN DU JOUR — 2026-12-05/);
assert.match(report.text, /Actions : 1\/3 réalisées/);
assert.match(report.text, /Habitudes : 1\/2 réalisées/);
assert.match(report.text, /1 réalisées · 1 non réalisées · 1 reportées · 1 en attente/);
assert.match(report.text, /Action en attente/);
assert.match(report.text, /Sport/);
assert.doesNotMatch(report.text, /Annulée|Type inconnu/);
assert.deepEqual(report.openItems.map(item => item.id), ["a2", "h2"]);

const empty = buildEveningReport([], "2026-12-06");
assert.match(empty.text, /Actions : 0\/0 réalisées/);
assert.match(empty.text, /Aucun élément restant en attente/);
assert.equal(empty.openItems.length, 0);

console.log("Notification tests passed: daily totals, statuses, filtering and pending actions.");
