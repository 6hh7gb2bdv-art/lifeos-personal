import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const html = await readFile("mobile-app/index.html");
const server = createServer((_request, response) => {
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const origin = `http://127.0.0.1:${address.port}`;
const browser = await chromium.launch({ headless: true, args: ["--no-sandbox"] });
const page = await browser.newPage({ acceptDownloads: true });
const pageErrors = [];

page.on("pageerror", (error) => pageErrors.push(error.message));

try {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("ines-os-browser-test-seeded")) {
      localStorage.setItem(
        "lifeos-mobile-v1",
        JSON.stringify({ tasks: [], customRoot: { preserved: true } }),
      );
      sessionStorage.setItem("ines-os-browser-test-seeded", "1");
    }
    localStorage.setItem("ines-os-sfx-v1", "off");
  });

  await page.goto(origin, { waitUntil: "domcontentloaded" });
  await page.locator('nav button[data-page="work"]').click();
  await page.locator("#work details.work-accordion").nth(1).locator("summary").click();

  const createTask = async (label) => {
    await page.locator("#taskInput").fill(label);
    await page.locator("#taskForm button").click();
    await page.waitForFunction(
      (text) => JSON.parse(localStorage.getItem("lifeos-mobile-v1") || "{}").tasks
        .some((task) => task.text === text),
      label,
    );
  };

  await createTask("INES-OS browser persistence test");
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem("lifeos-mobile-v1")));
  console.log("Before reload:", JSON.stringify(stored));
  assert.equal(stored.tasks.length, 1);
  assert.equal(stored.customRoot.preserved, true);

  await page.reload({ waitUntil: "domcontentloaded" });
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem("lifeos-mobile-v1")));
  console.log("After reload:", JSON.stringify(stored));
  assert.equal(stored.tasks[0].text, "INES-OS browser persistence test");
  assert.equal(stored.customRoot.preserved, true);
  console.log("PASS: task persistence and unknown-field preservation after reload");

  await page.locator('nav button[data-page="space"]').click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.locator("#export").click(),
  ]);
  const backupPath = await download.path();
  assert.ok(backupPath, "backup export did not produce a downloadable file");
  const backup = JSON.parse(await readFile(backupPath, "utf8"));
  assert.equal(backup.app, "INES-OS");
  assert.equal(backup.data.tasks.length, 1);
  console.log("PASS: full backup export");

  await page.locator('nav button[data-page="work"]').click();
  await page.locator("#work details.work-accordion").nth(1).locator("summary").click();
  await createTask("Temporary task to be removed by restore");
  await page.locator('nav button[data-page="space"]').click();

  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#backupImport").setInputFiles({
    name: "ines-os-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.waitForFunction(
    () => document.getElementById("backupStatus").textContent.includes("Restauration réussie"),
  );
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem("lifeos-mobile-v1")));
  console.log("Restored snapshot:", JSON.stringify(stored.tasks), "Export snapshot:", JSON.stringify(backup.data.tasks));
  assert.equal(stored.tasks.length, 1);
  assert.equal(stored.tasks[0].text, "INES-OS browser persistence test");
  console.log("PASS: backup import replaces the current snapshot with the validated backup");

  const beforeInvalidImport = await page.evaluate(() => localStorage.getItem("lifeos-mobile-v1"));
  await page.locator("#backupImport").setInputFiles({
    name: "invalid-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      app: "INES-OS",
      data: { tasks: [{ id: "invalid", text: "must not be imported" }], finance: { transactions: "invalid" } },
    })),
  });
  await page.waitForFunction(
    () => document.getElementById("backupStatus").textContent.includes("Restauration impossible"),
  );
  assert.equal(await page.evaluate(() => localStorage.getItem("lifeos-mobile-v1")), beforeInvalidImport);
  console.log("PASS: invalid nested backup is rejected without changing local data");

  const beforeRollback = await page.evaluate(() => ({
    data: localStorage.getItem("lifeos-mobile-v1"),
    timestamp: localStorage.getItem("ines-os-local-updated-at-v1"),
  }));
  await page.evaluate(() => {
    const original = Storage.prototype.setItem;
    let failOnce = true;
    Storage.prototype.setItem = function (key, value) {
      if (key === "lifeos-mobile-v1" && failOnce) {
        failOnce = false;
        throw new DOMException("Simulated quota failure", "QuotaExceededError");
      }
      return original.call(this, key, value);
    };
  });
  page.once("dialog", (dialog) => dialog.accept());
  await page.locator("#backupImport").setInputFiles({
    name: "rollback-backup.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await page.waitForFunction(
    () => document.getElementById("backupStatus").textContent.includes("Restauration impossible"),
  );
  const afterRollback = await page.evaluate(() => ({
    data: localStorage.getItem("lifeos-mobile-v1"),
    timestamp: localStorage.getItem("ines-os-local-updated-at-v1"),
  }));
  assert.deepEqual(afterRollback, beforeRollback);
  console.log("PASS: failed storage write rolls back data and timestamps");

  assert.deepEqual(pageErrors, [], "uncaught browser errors were reported");
  console.log("PASS: no uncaught browser errors");
} finally {
  await browser.close();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
}
