// The mounted handler against a temporary data root: write header, demo profile, records, receipts, invoice payment, bank match.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dir = mkdtempSync(join(tmpdir(), "books-srv-"));
process.env.MSC_DATA_ROOT = dir;
process.env.SUITE_INSTANCE = "mono";   // the books with invoices are the business suite's
process.env.LOCALAPPDATA = join(dir, "nothing");   // never pick up older data of this PC
for (const app of ["bookkeeping", "invoices"]) mkdirSync(join(dir, "Monoframe", app), { recursive: true });   // present, so nothing is copied in
let handler;
const server = createServer((req, res) => handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)));
const port = /** @type {any} */ (server.address()).port;
process.env.SUITE_PORT = String(port);
({ handler } = await import("../server.mjs"));
await (await import("../../../mono-backoffice/apps/invoices/server.mjs")).demoReady;
after(() => { server.close(); rmSync(dir, { recursive: true, force: true }); });

const post = (p, body, headers = { "x-bookkeeping-app": "1" }) => fetch(`http://127.0.0.1:${port}${p}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
const json = async (p, body) => { const r = await post(p, body); return { status: r.status, ...(await r.json()) }; };

test("writes need the app's header; the profile is checked", async () => {
  assert.equal((await post("/api/year", { profile: "jane-doe", year: 2026 }, {})).status, 403);
  assert.equal((await post("/api/year", { profile: "../x", year: 2026 })).status, 400);
  assert.equal((await post("/api/year", { profile: "nobody", year: 2026 })).status, 404);
  assert.equal((await post("/api/year", { profile: "jane-doe", year: 1999 })).status, 400);
});

test("the demo has figures, with the invoices of the Invoices demo", async () => {
  const y = await json("/api/year", { profile: "jane-doe", year: 2026 });
  assert.equal(y.status, 200);
  assert.ok(y.figures.revenue > 0 && y.figures.meetsHours);
  assert.equal(y.invoices.length, 2);
  assert.equal(y.records.asset.length, 1);
});

test("paying an invoice is stored in the invoice itself", async () => {
  const sent = (await json("/api/year", { profile: "jane-doe", year: 2026 })).invoices.find((i) => i.status === "verstuurd");
  assert.equal((await json("/api/paid", { profile: "jane-doe", type: "invoice", id: sent.id, paidOn: "2026-12-01" })).status, 200);
  const after_ = (await (await import("../../../mono-backoffice/apps/invoices/server.mjs")).readInvoices("jane-doe")).find((i) => i.id === sent.id);
  assert.deepEqual([after_.status, after_.betaaldOp], ["betaald", "2026-12-01"]);
});

test("records: add, change, receipt, export, delete", async () => {
  await json("/api/profiles", { name: "test" });
  const base = { profile: "test", type: "expense" };
  const record = { date: "2026-05-01", supplier: "Shop", category: "office", amountCents: 999 };
  const made = await json("/api/save", { ...base, record });
  assert.equal(made.status, 200);
  assert.equal((await json("/api/save", { ...base, record: { id: made.id, ...record, amountCents: 1999 } })).status, 200);
  assert.equal((await json("/api/receipt", { ...base, id: made.id, name: "x.exe", data: Buffer.from("MZ.....").toString("base64") })).status, 400);
  const pdf = Buffer.from("%PDF-1.4 test").toString("base64");
  assert.equal((await json("/api/receipt", { ...base, id: made.id, name: "bon.pdf", data: pdf })).status, 200);
  assert.equal((await json("/api/receipt/get", { ...base, id: made.id })).data, pdf);
  assert.match((await json("/api/export", { profile: "test", year: 2026, kind: "expense" })).csv, /19,99.*bon\.pdf/);
  assert.match((await json("/api/export", { profile: "test", year: 2026, kind: "overview" })).csv, /revenue/);
  assert.equal((await json("/api/match", { profile: "test" })).bank, false);
  assert.equal((await json("/api/delete", { ...base, id: made.id })).status, 200);
  assert.equal((await json("/api/year", { profile: "test", year: 2026 })).records.expense.length, 0);
});

test("server code, tests and data are not served", async () => {
  for (const p of ["/server.mjs", "/lib/calc.mjs", "/tests/calc.test.mjs", "/package.json"]) assert.equal((await fetch(`http://127.0.0.1:${port}${p}`)).status, 403);
  assert.equal((await fetch(`http://127.0.0.1:${port}/js/app.mjs`)).status, 200);
});

test("the PDF of a saved letter becomes a receipt, stored by content hash", async () => {
  const box = join(dir, "Monoframe", "berichtenbox", "Archief");
  mkdirSync(box, { recursive: true });
  writeFileSync(join(box, "a.pdf"), "%PDF-1.4 made up");
  writeFileSync(join(box, "b.pdf"), "not a pdf");
  writeFileSync(join(dir, "Monoframe", "berichtenbox", "index.csv"), ["folder,date,sender,subject,text_file,attachments,message_id", "Archief,2099-01-02,Dienst,Bericht,Archief/a.txt,a.pdf; b.pdf,m1"].join("\n"));
  assert.equal((await json("/api/receipt/letters", { profile: "jane-doe", page: 0 })).status, 409);
  assert.equal((await json("/api/profiles", { name: "letters-test" })).status, 200);
  const list = await json("/api/receipt/letters", { profile: "letters-test", page: 0 });
  assert.deepEqual(list.items[0].files, ["a.pdf", "b.pdf"]);
  const made = await json("/api/save", { profile: "letters-test", type: "expense", record: { date: "2026-01-02", supplier: "Shop", description: "", category: "other", amountCents: 100, businessPct: 100, paidOn: "" } });
  const ask = { profile: "letters-test", type: "expense", id: made.id, messageId: "m1" };
  assert.equal((await json("/api/receipt/letter", { ...ask, index: 1 })).status, 400);
  assert.equal((await json("/api/receipt/letter", { ...ask, index: 0 })).status, 200);
  const got = await json("/api/receipt/get", { profile: "letters-test", type: "expense", id: made.id });
  assert.equal(Buffer.from(got.data, "base64").toString(), "%PDF-1.4 made up");
});
