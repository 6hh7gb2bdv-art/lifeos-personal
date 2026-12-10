import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("mobile-app/index.html", "utf8") + "\n" + readFileSync("mobile-app/app.js", "utf8");
const helperMatch = html.match(/function financeMaxCents\(\)\{[\s\S]*?(?=function renderFinance\(\)\s*\{)/);
assert.ok(helperMatch, "integer-cent finance helpers must exist");

const data = {
  finance: {
    transactions: [{ id: "tx-1", amount: 12.34 }],
    savings: [{
      id: "saving-legacy",
      name: "Ancien objectif",
      target: 1000.10,
      current: 250.29,
      xpEntries: [{ amount: 20.25, xp: 2, date: 1764806400000 }]
    }],
    completedSavings: [{
      id: "saving-cents",
      name: "Objectif centimes",
      targetCents: 50000,
      currentCents: 50000,
      target: 400,
      current: 400,
      xpEntries: []
    }]
  }
};
const finance = new Function("data", helperMatch[0] + `
  return {
    financeMaxCents,
    financeToCents,
    financeFromCents,
    moneyCents,
    savingTargetCents,
    savingCurrentCents,
    setSavingAmounts,
    normalizeFinanceData,
    savingXPForProgress,
    reverseSavingEntry,
    activeSavingEntries,
    archiveCompletedSavings
  };
`)(data);

assert.equal(finance.financeToCents("12.34"), 1234);
assert.equal(finance.financeToCents("12,34"), 1234);
assert.equal(finance.financeToCents("0.005"), 1, "third decimal must round half-up");
assert.equal(finance.financeToCents("1.004"), 100, "sub-half-cent values must round down");
assert.equal(finance.financeToCents(1.005), 101, "numeric floating-point inputs must round to the nearest cent");
assert.equal(finance.financeToCents("0"), 0);
for (const invalid of ["", "-1", "NaN", "1e3", "12,3,4", Infinity, NaN, -0.01]) {
  assert.equal(finance.financeToCents(invalid), null, "invalid or negative amount must be rejected: " + String(invalid));
}
assert.equal(finance.financeToCents("90071992547409.92"), null, "unsafe cent totals must be rejected");
assert.equal(finance.financeFromCents(1234), 12.34);
assert.equal(finance.financeFromCents(-1), 0);
assert.equal(finance.moneyCents(1234), new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(12.34));

assert.equal(finance.normalizeFinanceData(data.finance), true, "legacy savings must migrate");
const legacy = data.finance.savings[0];
assert.equal(legacy.targetCents, 100010);
assert.equal(legacy.currentCents, 25029);
assert.equal(legacy.target, 1000.10, "legacy euro mirror must remain compatible");
assert.equal(legacy.current, 250.29);
assert.equal(legacy.xpEntries[0].amountCents, 2025);
assert.equal(legacy.xpEntries[0].amount, 20.25);
assert.equal(legacy.xpEntries[0].xp, 2, "migration must not change previously awarded XP");
assert.equal(typeof legacy.xpEntries[0].id, "string", "legacy XP entries need stable IDs");
assert.equal(legacy.xpEntries[0].reversed, false);
assert.equal(data.finance.completedSavings[0].targetCents, 50000, "canonical cents must win over stale euro mirrors");
assert.deepEqual(data.finance.transactions, [{ id: "tx-1", amount: 12.34 }], "unrelated finance data must survive migration");

const migratedSnapshot = JSON.stringify(data.finance);
assert.equal(finance.normalizeFinanceData(data.finance), false, "second migration must be a no-op");
assert.equal(JSON.stringify(data.finance), migratedSnapshot, "migration must be idempotent");

const target = { targetCents: 10000, currentCents: 1000 };
assert.equal(finance.savingXPForProgress(target), 10);
finance.setSavingAmounts(target, 10000, 1050);
assert.equal(finance.savingXPForProgress(target), 11, "XP progress must be computed from integer cents");
finance.setSavingAmounts(target, 10000, 0);
assert.equal(finance.savingXPForProgress(target), 0);

const entry = { id: "entry-1", amountCents: 250, amount: 2.5, xp: 3, reversed: false };
assert.deepEqual(finance.reverseSavingEntry(entry), { amountCents: 250, xp: 3 });
assert.equal(entry.reversed, true);
assert.deepEqual(finance.reverseSavingEntry(entry), { amountCents: 0, xp: 0 }, "an XP entry must never be reversed twice");
const history = { xpEntries: [entry, { id: "entry-2", amountCents: 100, xp: 0, reversed: false }] };
assert.equal(finance.activeSavingEntries(history).length, 1, "reversed XP entries must not remain undoable");

const archiveData = {
  finance: {
    savings: [
      { id: "finished", targetCents: 1000, currentCents: 1000, xpEntries: [] },
      { id: "ongoing", targetCents: 1000, currentCents: 999, xpEntries: [] }
    ],
    completedSavings: []
  }
};
const archive = new Function("data", helperMatch[0] + "; return archiveCompletedSavings;")(archiveData);
assert.equal(archive(), true);
assert.equal(archiveData.finance.savings.length, 1);
assert.equal(archiveData.finance.savings[0].id, "ongoing");
assert.equal(archiveData.finance.completedSavings.length, 1);
assert.equal(archiveData.finance.completedSavings[0].id, "finished");
assert.ok(archiveData.finance.completedSavings[0].completedAt);
assert.equal(archive(), false, "archiving must be idempotent");

const saveBody = html.match(/const save=\(\)=>\s*\{[\s\S]*?\n\};/);
assert.ok(saveBody, "canonical save function must exist");
assert.doesNotMatch(saveBody[0], /archiveCompletedSavings\(/, "generic persistence must not mutate savings state");
assert.match(html, /normalizeFinanceData\(state\.finance\)/, "cloud snapshots must migrate finance data");
assert.match(html, /normalizeFinanceData\(restored\.finance\)/, "backup restoration must migrate finance data");
assert.match(html, /amountCents,amount:financeFromCents\(amountCents\),xp:reward/, "new XP entries must persist integer cents");
assert.match(html, /entry\.reversed=true/, "undo must mark entries reversed rather than deleting audit state");

console.log("Finance integrity tests passed: cent conversion, migration, idempotency, XP reversal and savings archiving.");
