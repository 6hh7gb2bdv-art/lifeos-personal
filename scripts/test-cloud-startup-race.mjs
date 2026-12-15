import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const app=readFileSync(new URL("../mobile-app/app.js",import.meta.url),"utf8");
const helper=app.match(/function hasLocalMutatedSince\(version\)\{[^}]+\}/)?.[0];
assert.ok(helper,"The cloud snapshot mutation guard must exist.");
const sandbox={localMutationVersion:4};
runInNewContext(helper+";globalThis.guard=hasLocalMutatedSince;",sandbox);
assert.equal(sandbox.guard(4),false,"An unchanged local state may accept a cloud snapshot.");
sandbox.localMutationVersion=5;
assert.equal(sandbox.guard(4),true,"A local edit during cloud loading must block the stale snapshot.");
assert.equal(sandbox.guard(5),false,"A new snapshot may use the latest mutation version.");

assert.match(app,/let localMutationVersion=0;/,"Local mutations must have a monotonic in-memory version.");
assert.match(app,/function markLocalMutation\(\)\{\s*localMutationVersion\+\+;/,"Every successful local save must advance the mutation version.");
assert.match(app,/async function reconcileCloudSession\(expectedMutationVersion=localMutationVersion\)/,"Cloud reconciliation must retain the version captured before its request.");
assert.match(app,/if\(hasLocalMutatedSince\(mutationVersionAtStart\)\)\{\s*shouldPush=true;/,"A local edit during the initial cloud read must be pushed, not replaced.");
assert.match(app,/async function applyCloudSnapshot\(cloudData,updatedAt,expectedMutationVersion=localMutationVersion\)/,"Cloud snapshot application must accept an expected mutation version.");
assert.match(app,/if\(hasLocalMutatedSince\(expectedMutationVersion\)\)throw new Error/,"A late local edit must abort snapshot replacement after asynchronous backup.");
assert.match(app,/if\(!save\(\)\)\{data\.tasks\.shift\(\);return false\}/,"An action whose local save fails must be rolled back instead of shown as saved.");
assert.match(app,/await reconcileCloudSession\(authMutationVersion\)/,"Edits made while logging in must be protected from the subsequent cloud read.");

console.log("Cloud startup race tests passed: local edits survive initial sync and failed task saves are rolled back.");
