import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8") + "\n" + readFileSync("mobile-app/app.js", "utf8");
const match = html.match(/function normalizeJournalData\(state\)[\s\S]*?(?=function healthStableValue\(value\)\s*\{)/);
assert.ok(match, "journal migration helper must exist");

const addMatch = html.match(/function addJournalEntry\(state,body,saveEntry,now,dateText\)\{[\s\S]*?\n\}/);
assert.ok(addMatch, "journal creation helper must exist");
const journal = new Function(match[0] + "\n" + addMatch[0] + `
 return { normalizeJournalData, addJournalEntry };
`)();

const legacy = [
 { id: 12, body: "Entrée conservée", date: "01/12/2026 10:00:00", createdAt: 1796119200000 },
 { body: "Sans identifiant", date: "02/12/2026 10:00:00", createdAt: 1796205600000 },
 { id: "duplicate", body: "ID original", createdAt: 1796205601000, updatedAt: 1796205602000 },
 { id: "duplicate", body: "ID dupliqué", createdAt: 1796205603000 },
 { body: "Collision à éviter", createdAt: 1796205604000 },
 { id: "legacy-note-4", body: "ID déjà valide", createdAt: 1796205605000 }
];
const state = { notes: legacy };
assert.equal(journal.normalizeJournalData(state), true);
assert.equal(state.notes[0].id, 12, "existing ids must be preserved");
assert.equal(state.notes[0].updatedAt, state.notes[0].createdAt, "legacy updatedAt must default to creation time");
assert.equal(state.notes[1].id, "legacy-note-1");
assert.equal(state.notes[2].id, "duplicate", "first occurrence of duplicate id must be preserved");
assert.equal(state.notes[3].id, "legacy-note-3", "duplicate ids must receive deterministic replacement ids");
assert.equal(state.notes[4].id, "legacy-note-4-1", "generated ids must not collide with existing ids later in the list");
assert.equal(state.notes[5].id, "legacy-note-4", "valid existing ids must be reserved and preserved");
assert.equal(state.notes[2].updatedAt, 1796205602000, "valid updatedAt must be preserved");
assert.equal(state.notes[3].updatedAt, state.notes[3].createdAt, "missing updatedAt must inherit createdAt");
assert.equal(state.notes[0].body, "Entrée conservée");
assert.equal(state.notes[0].date, "01/12/2026 10:00:00");
assert.equal(state.notes[0].createdAt, 1796119200000);

const snapshot = JSON.stringify(state);
assert.equal(journal.normalizeJournalData(state), false, "migration must be idempotent");
assert.equal(JSON.stringify(state), snapshot, "second migration must not mutate notes");

const emptyState = {};
assert.equal(journal.normalizeJournalData(emptyState), true, "missing notes array must be initialized");
assert.deepEqual(emptyState.notes, []);

const invalidState = { notes: "not-an-array" };
assert.equal(journal.normalizeJournalData(invalidState), true);
assert.deepEqual(invalidState.notes, []);

assert.match(html, /normalizeJournalData\(data\)/, "local startup must migrate journal entries");
assert.match(html, /normalizeJournalData\(state\)/, "cloud normalization must migrate journal entries");
assert.match(html, /normalizeJournalData\(restored\)/, "backup restoration must migrate journal entries");
assert.match(html, /updatedAt:timestamp/, "new journal entries must initialize updatedAt from the captured timestamp");
assert.match(html, /n\.updatedAt=Date\.now\(\)/, "editing an entry must refresh updatedAt");
assert.match(html, /data\.notes\.find\(entry=>entry&&typeof entry==="object"&&String\(entry\.id\)===b\.dataset\.noteEdit\)/, "editing must resolve by stable id");
assert.match(html, /data\.notes\.findIndex\(entry=>entry&&typeof entry==="object"&&String\(entry\.id\)===b\.dataset\.noteDelete\)/, "deletion must resolve by stable id");
assert.doesNotMatch(html, /data\.notes\[Number\(b\.dataset\.note(Edit|Delete)\)\]/, "journal actions must not depend on array positions");
assert.match(html, /addJournalEntry\(data,body,save,now,new Date\(now\)\.toLocaleString\("fr-FR"\)\)/, "journal form must use the persistence-aware creation helper");
assert.match(html, /if\(addJournalEntry\(data,body,save,now,new Date\(now\)\.toLocaleString\("fr-FR"\)\)\)\{\s*input\.value="";/, "journal input must clear only after a successful local save");
assert.match(html, /saveEntry\(\)!==true/, "failed local writes must be detected before clearing the journal form");

const persistedState = { notes: [] };
let storedSnapshot = null;
const persist = () => { storedSnapshot = JSON.stringify(persistedState); return true; };
for (const [body,now] of [["Première entrée",1000],["Deuxième entrée",2000],["Troisième entrée",3000]]) {
 assert.equal(journal.addJournalEntry(persistedState,body,persist,now,new Date(now).toLocaleString("fr-FR")), true);
}
const reloaded = JSON.parse(storedSnapshot);
assert.equal(reloaded.notes.length,3,"all initial journal entries must survive serialization and reload");
assert.deepEqual(reloaded.notes.map(note=>note.body),["Troisième entrée","Deuxième entrée","Première entrée"]);
assert.equal(journal.normalizeJournalData(reloaded),false,"valid persisted entries must not be rewritten during startup normalization");
assert.deepEqual(reloaded.notes.map(note=>note.body),["Troisième entrée","Deuxième entrée","Première entrée"],"startup normalization must preserve all existing entries");
assert.equal(new Set(reloaded.notes.map(note=>String(note.id))).size,3,"new journal entries must have unique stable IDs");

const failedState = { notes: [{ id:"existing", body:"Entrée précédente" }] };
const failedSave = () => false;
assert.equal(journal.addJournalEntry(failedState,"Nouvelle entrée",failedSave,4000,"04/01/1970 01:06:40"),false,"a failed local write must be reported");
assert.deepEqual(failedState.notes,[{ id:"existing", body:"Entrée précédente" }],"a failed write must not leave an unsaved entry in the in-memory journal");
assert.equal(journal.addJournalEntry(failedState,"   ",persist,5000,""),false,"empty journal entries must be ignored");

console.log("Journal integrity tests passed: legacy IDs, duplicate IDs, updatedAt migration, idempotence, stable-ID actions, creation persistence and failed writes.");
