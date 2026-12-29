// The personal year overview keeps no invoices: it neither loads nor lists them, and says so when asked to change one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("the personal suite shows no invoices and writes none", async () => {
  const dir = mkdtempSync(join(tmpdir(), "books-own-"));
  process.env.MSC_DATA_ROOT = dir;
  process.env.LOCALAPPDATA = join(dir, "nothing");
  delete process.env.SUITE_INSTANCE;
  mkdirSync(join(dir, "PersonalSuite", "bookkeeping"), { recursive: true });
  let handler;
  const server = createServer((req, res) => handler(req, res));
  await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
  const port = /** @type {any} */ (server.address()).port;
  process.env.SUITE_PORT = String(port);
  ({ handler } = await import("../server.mjs"));
  const post = async (p, body) => { const r = await fetch(`http://127.0.0.1:${port}${p}`, { method: "POST", headers: { "Content-Type": "application/json", "x-bookkeeping-app": "1" }, body: JSON.stringify(body) }); return { status: r.status, body: await r.json() }; };
  const year = await post("/api/year", { profile: "jane-doe", year: 2026 });
  assert.equal(year.status, 200);
  assert.deepEqual(year.body.invoices, []);
  assert.equal((await post("/api/paid", { profile: "jane-doe", type: "invoice", id: "x", paidOn: "2026-12-01" })).status, 404);
  assert.equal(existsSync(join(dir, "PersonalSuite", "invoices")), false);
  server.close();
  rmSync(dir, { recursive: true, force: true });
});
