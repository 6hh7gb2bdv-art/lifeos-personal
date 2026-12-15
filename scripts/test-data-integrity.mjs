import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8") + "\n" + readFileSync("mobile-app/app.js", "utf8");
const match = html.match(/function normalizeBackupPayload\(payload\)\s*\{[\s\S]*?\n\}/);
assert.ok(match, "normalizeBackupPayload must exist in the application source");
const financeHelpers = html.match(/function financeMaxCents\(\)\{[\s\S]*?(?=function renderFinance\(\)\s*\{)/);
assert.ok(financeHelpers, "integer-cent finance helpers must exist");
const healthHelpers = html.match(/function healthStableValue\(value\)[\s\S]*?(?=function renderHealthGoals\(\)\s*\{)/);
assert.ok(healthHelpers, "health integrity helpers must exist");
const journalHelpers = html.match(/function normalizeJournalData\(state\)[\s\S]*?(?=function healthStableValue\(value\)\s*\{)/);
assert.ok(journalHelpers, "journal integrity helpers must exist");
const normalizeBackupPayload = new Function("function parisCalendarDay(){return '2026-12-05'};" + financeHelpers[0] + ";" + healthHelpers[0] + ";" + journalHelpers[0] + ";" + match[0] + "; return normalizeBackupPayload;")();

const complete = {
  tasks: [{ id: "task-1" }],
  goals: [],
  health: [
    { date: "2026-12-04", steps: 8000, importedAt: 100 },
    { date: "2026-12-04", steps: 8000, importedAt: 200 }
  ],
  healthGoals: [{ id: "health-down", start: 100, current: 80, target: 70 }],
  healthRoutines: { sleep: { target: 8 } },
  healthRoutineLogs: { "2026-12-04": ["sleep"] },
  attributeHistory: [{ id: "attribute-1", points: 12 }],
  attributeHistoryInitialized: true,
  finance: { transactions: [{ id: "tx-1" }], savings: [], completedSavings: [] },
  progression: { xp: 123, events: [{ id: "xp-1" }] },
  futureModule: { retained: true }
};
const restored = normalizeBackupPayload(complete);
for (const key of ["tasks", "healthRoutines", "healthRoutineLogs", "attributeHistory", "attributeHistoryInitialized", "progression", "futureModule"]) {
  assert.deepEqual(restored[key], complete[key], "field " + key + " must survive restoration");
}
assert.deepEqual(restored.finance.transactions, complete.finance.transactions, "finance transactions must survive restoration");
assert.deepEqual(restored.finance.savings, complete.finance.savings, "finance savings must survive restoration");
assert.equal(restored.finance.dataVersion, 1, "finance schema migration must be applied during restoration");
assert.equal(restored.health.length, 1, "backup restoration must deduplicate repeated health records");
assert.equal(restored.healthGoals[0].direction, "decrease", "backup restoration must infer legacy decreasing goals");
assert.deepEqual(restored.healthGoals[0].history, [], "backup restoration must initialize missing health history");
assert.notEqual(restored, complete, "restoration must produce an independent object");
assert.notEqual(restored.tasks, complete.tasks, "nested arrays must be cloned");

const legacy = normalizeBackupPayload({ tasks: [{ id: "legacy" }], goals: [] });
assert.deepEqual(legacy.tasks, [{ id: "legacy" }]);
for (const key of ["completedGoals", "habits", "notes", "health", "healthGoals", "healthTrackers", "attributeHistory"]) {
  assert.deepEqual(legacy[key], [], "legacy backup should default " + key);
}
assert.deepEqual(legacy.healthRoutines, {});
assert.deepEqual(legacy.healthRoutineLogs, {});
assert.deepEqual(legacy.finance.transactions, []);
assert.deepEqual(legacy.finance.savings, []);
assert.deepEqual(legacy.finance.completedSavings, []);
assert.equal(legacy.finance.dataVersion, 1, "legacy backup finance schema must be migrated");
assert.deepEqual(legacy.progression.events, []);
assert.equal(legacy.progression.xp, 0);

for (const invalid of [null, [], { tasks: "not-an-array" }, { attributeHistory: {} }, { finance: [] }, { finance: { transactions: {} } }, { progression: [] }, { progression: { events: {} } }, { healthRoutines: [] }, { healthRoutineLogs: [] }]) {
  assert.throws(() => normalizeBackupPayload(invalid), "invalid backup structures must be rejected");
}


const worker = readFileSync("telegram-backend/src/index.js", "utf8");
assert.match(worker, /baseUpdatedAt !== session\.updated_at/, "cloud writes must match the exact server revision observed by the client");
assert.match(worker, /new Date\(Math\.max\(Date\.now\(\), Date\.parse\(session\.updated_at\) \+ 1\)\)/, "cloud revisions must be generated monotonically by the server");
assert.match(html, /baseUpdatedAt:cloudRevisionAt/, "client writes must send the last confirmed cloud revision");
assert.match(worker, /WHERE id = \? AND updated_at = \?/ , "cloud writes must compare-and-swap against the observed server revision");

assert.match(html, /function preserveCloudConflict\(/, "local cloud-conflict snapshots must be preserved");
assert.match(html, /function exportCloudConflict\(/, "preserved cloud-conflict snapshots must be exportable");
assert.match(html, /const save=\(\)=>\s*\{[\s\S]*?catch\(error\)/, "local save failures must be handled");
assert.doesNotMatch(html, /function render\(\)\s*\{\s*applyMissedDeadlines\(/, "deadline penalties must not run inside render");
assert.doesNotMatch(html, /function renderFinance\(\)\s*\{\s*archiveCompletedSavings\(/, "completed savings must not be archived inside render");
assert.match(html, /function localDay\(d=new Date\(\)\)\{return parisCalendarDay\(d\)\}/, "calendar day calculations must use Europe/Paris");
assert.match(html, /new Date\(day\+"T12:00:00Z"\)\.getUTCDay\(\)/, "habit weekdays must not depend on device timezone");

const dateHelpers = html.match(/function localDay\(d=new Date\(\)\)\{[^\n]+\}\nfunction parisCalendarDay\(d=new Date\(\)\)\{[^\n]+\}/);
assert.ok(dateHelpers, "Paris calendar helpers must be available");
const getParisDay = new Function(dateHelpers[0] + "; return localDay;")();
assert.equal(getParisDay(new Date("2026-12-04T23:30:00.000Z")), "2026-12-05", "Paris midnight boundary must use the Paris calendar date");
assert.equal(getParisDay(new Date("2026-12-05T00:30:00.000Z")), "2026-12-05", "UTC and Paris date boundary must not split one Paris day");


const routineMatch = html.match(/function routineLog\(day=routineToday\(\),create=true\)\s*\{[\s\S]*?\n\}/);
assert.ok(routineMatch, "health routine log accessor must exist");
const routineFactory = new Function("data", "routineToday", routineMatch[0] + "; return routineLog;");
const routineData = { healthRoutineLogs: {} };
const routineLog = routineFactory(routineData, () => "2026-12-05");
const displayLog = routineLog("2026-12-05", false);
assert.deepEqual(routineData.healthRoutineLogs, {}, "displaying health routines must not create persistent daily logs");
assert.deepEqual(displayLog.sleep, { hours: null, bedtime: "", wakeTime: "", validated: false });
routineLog("2026-12-05", true);
assert.ok(routineData.healthRoutineLogs["2026-12-05"], "explicit routine actions may create a daily log");
assert.match(html, /const day=routineToday\(\),log=routineLog\(day,false\)/, "health routine rendering must use a non-mutating read");
assert.match(html, /!Array\.isArray\(data\.tasks\)\|\|!Array\.isArray\(data\.goals\)\|\|!Array\.isArray\(data\.notes\)/, "invalid local state shapes must be preserved for recovery");


const hasDataMatch = html.match(/function cloudStateHasData\(value\)\s*\{[\s\S]*?\n\}/);
assert.ok(hasDataMatch, "cloud data detector must exist");
const cloudStateHasData = new Function(hasDataMatch[0] + "; return cloudStateHasData;")();
assert.equal(cloudStateHasData({ tasks: [], goals: [], notes: [], health: [] }), false, "empty local installations must not be treated as user data");
assert.equal(cloudStateHasData({ tasks: [{ id: "local" }], goals: [] }), true, "existing local records must be recognized");
assert.match(html, /if\(accountMode==="login"\)\s*\{[\s\S]*?await reconcileCloudSession\(authMutationVersion\)/, "login must reconcile local and cloud state using the mutation version captured before authentication");
assert.match(worker, /Array\.from\(password\)\.length < 12/, "new cloud accounts must require stronger passwords");
assert.match(html, /accountMode==="register"&&Array\.from\(password\)\.length<12/, "registration UI must enforce the new password rule");
assert.match(html, /hasLocalRecords\?\s*"1970-01-01T00:00:00\.000Z"/, "legacy local data without a timestamp must not appear newer than cloud data by default");


const readEnvelopeMatch = html.match(/async function readBackupEnvelope\(parsed\)\s*\{[\s\S]*?\n\}/);
assert.ok(readEnvelopeMatch, "versioned backup envelope reader must exist");
const envelopeFactory = new Function(
  "backupDigest", "normalizeBackupPayload",
  readEnvelopeMatch[0] + "; return readBackupEnvelope;"
);
const readBackupEnvelope = envelopeFactory(async () => "a".repeat(64), value => value);
const validEnvelope = { app: "INES-OS", schemaVersion: 2, exportedAt: "2026-12-05T00:00:00.000Z", integrity: { algorithm: "SHA-256", digest: "a".repeat(64) }, data: { tasks: [] } };
assert.deepEqual((await readBackupEnvelope(validEnvelope)).data, validEnvelope.data, "verified v2 backups should be accepted");
await assert.rejects(() => readBackupEnvelope({ ...validEnvelope, schemaVersion: 3 }), /non prise en charge/, "future schema versions must be rejected");
await assert.rejects(() => readBackupEnvelope({ ...validEnvelope, integrity: { algorithm: "SHA-256", digest: "b".repeat(64) } }), /intégrité/, "modified backups must be rejected");
await assert.rejects(() => readBackupEnvelope({ ...validEnvelope, integrity: null }), /empreinte/, "v2 backups without integrity metadata must be rejected");
assert.match(html, /async function createLocalRestorePoint\(reason(?:,snapshotOverride)?\)/, "sensitive operations must create local restore points");
assert.match(html, /createLocalRestorePoint\("avant restauration JSON"(?:,previousData)?\)/, "restore import must snapshot existing data first");
assert.match(html, /createLocalRestorePoint\("avant réinitialisation"(?:,previousData)?\)/, "reset must snapshot existing data first");
assert.match(html, /backupPreview/, "backup import must display a preview");
assert.match(html, /schemaVersion:digest\?2:1/, "exports must use a version compatible with available integrity support");


assert.match(html, /const RESTORE_POINT_LIMIT=3/, "local recovery history must be bounded");
assert.match(html, /window\.indexedDB\.open\(RESTORE_POINT_DB_NAME,1\)/, "restore points should use IndexedDB rather than duplicate large snapshots in localStorage");
assert.match(html, /store\.delete\(item\.id\)/, "old restore points must be pruned");
assert.match(html, /await createLocalRestorePoint\("avant restauration JSON"(?:,previousData)?\)/, "JSON import must await durable restore-point creation");
assert.match(html, /\$\("resetSession"\)\.onclick=async\(\)=>\s*\{[\s\S]*?await createLocalRestorePoint\("avant réinitialisation"(?:,previousData)?\)/, "reset must await durable restore-point creation");
assert.match(html, /await createLocalRestorePoint\("avant remplacement par version cloud",localSnapshot\)/, "cloud snapshot replacement must be preceded by a durable restore point");
assert.match(html, /await createLocalRestorePoint\("avant retour arrière",previousData\)/, "historical restore must preserve the state being replaced");
assert.match(html, /if\(!save\(\)\)throw new Error\("L’enregistrement local a échoué\."\)/, "restore operations must use the canonical local save path");


assert.doesNotMatch(html, /^\s*(?!await )applyCloudSnapshot\(result\.data/gm, "cloud snapshot replacement must await its recovery checkpoint");
assert.match(html, /function cloudStateHasData\(value\)[\s\S]*?healthRoutines\?\.sleep\?\.targetHours/, "customized routine targets must be included in cloud reconciliation");
assert.match(html, /async function restoreLocalRestorePoint|\$\("restoreRestorePoint"\)\.onclick=async/, "recovery points must be restorable from the app");
assert.match(html, /RESTORE_POINT_LIMIT=3/, "recovery history must remain bounded");


const versionOne = { app: "INES-OS", schemaVersion: 1, data: { tasks: [], goals: [] } };
assert.equal((await readBackupEnvelope(versionOne)).version, 1, "version 1 backups must remain importable");
const legacyBackup = { tasks: [], goals: [], notes: [], health: [] };
assert.equal((await readBackupEnvelope(legacyBackup)).version, 0, "recognized legacy raw backups must remain importable");
await assert.rejects(() => readBackupEnvelope({ unrelated: true }), /reconnues/, "unrelated JSON files must not be accepted as empty backups");

const buildMatch = html.match(/async function buildBackupEnvelope\(snapshot\)\s*\{[\s\S]*?\n\}/);
assert.ok(buildMatch, "backup envelope builder must exist");
const buildEnvelope = new Function("backupDigest", buildMatch[0] + "; return buildBackupEnvelope;");
const buildWithHash = await buildEnvelope(async () => "c".repeat(64))({ tasks: [] });
assert.equal(buildWithHash.schemaVersion, 2, "SHA-256-capable exports must use schema version 2");
assert.equal(buildWithHash.integrity.digest, "c".repeat(64));
const buildWithoutHash = await buildEnvelope(async () => null)({ tasks: [] });
assert.equal(buildWithoutHash.schemaVersion, 1, "exports without WebCrypto must remain importable as version 1");
assert.equal(buildWithoutHash.integrity, undefined);

assert.match(html, /for\(let count=Math\.min\(RESTORE_POINT_LIMIT,ordered\.length\);count>=1;count--\)/, "localStorage fallback should shrink the recovery ring when quota is limited");
assert.match(html, /if\(hasLocalMutatedSince\(expectedMutationVersion\)\|\|localUpdatedAt!==snapshotTime\|\|JSON\.stringify\(data\)!==JSON\.stringify\(localSnapshot\)\)/, "cloud replacement must abort if local edits occur during checkpoint creation");

console.log("Data integrity tests passed: versioned backups, restore history, rollback, cloud replacement, local recovery and Paris dates.");
