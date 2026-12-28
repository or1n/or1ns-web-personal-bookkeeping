import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FIGURES, cleanSource, feedToken, readFeed, sameToken, yearFeed } from "../lib/feed.mjs";

const overview = { supported: true, figures: Object.fromEntries([...FIGURES, "debtors", "taxEstimate"].map((k, i) => [k, i + 1])) };
const data = { income: [{ id: "i1", date: "2026-02-01", amountCents: 100, customer: "A" }], expense: [{ id: "e1", date: "2025-12-31", amountCents: 5, supplier: "B" }] };
const feed = yearFeed({ year: 2026, overview, data, invoices: [{ id: "f1", date: "2026-03-01", revenue: 200, status: "verstuurd", customer: "C" }, { id: "f2", date: "2026-03-02", revenue: 9, status: "concept" }], today: "2026-12-28" });

test("the feed holds the listed figures and rows with their source, and no names", () => {
  assert.deepEqual(Object.keys(feed.figures), FIGURES);
  assert.deepEqual(feed.rows.map((r) => [r.source, r.id, r.cents]), [["invoices", "f1", 200], ["bookkeeping", "i1", 100]]);
  assert.doesNotMatch(JSON.stringify(feed), /customer|supplier/);
});

test("the token is made once and compared whole", async () => {
  const dir = mkdtempSync(join(tmpdir(), "feed-"));
  try {
    const token = await feedToken(dir);
    assert.match(token, /^[0-9a-f]{64}$/);
    assert.equal(await feedToken(dir), token);
    assert.ok(sameToken(token, token) && !sameToken(token.slice(1), token) && !sameToken(undefined, token));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("only https, or http on this PC, and nothing but an address", () => {
  const token = "a".repeat(64);
  assert.equal(cleanSource({ url: "" }), null);
  assert.equal(cleanSource({ url: "http://127.0.0.1:1234/", token }).url, "http://127.0.0.1:1234");
  assert.equal(cleanSource({ url: "https://books.example", token }).url, "https://books.example");
  for (const url of ["http://books.example", "https://u:p@books.example", "https://books.example/path", "file:///c:/x", "nonsense"]) assert.throws(() => cleanSource({ url, token }), url);
  assert.throws(() => cleanSource({ url: "https://books.example", token: "short" }));
});

test("an answer is read; anything else is refused", async () => {
  const source = { url: "http://127.0.0.1:1", token: "a".repeat(64), profile: "main" };
  const answer = (body, ok = true) => async () => ({ ok, status: ok ? 200 : 403, text: async () => JSON.stringify(body) });
  assert.equal((await readFeed(source, 2026, { request: answer(feed) })).figures.profit, feed.figures.profit);
  await assert.rejects(readFeed(source, 2026, { request: answer({ year: 2026, supported: true, figures: {} }) }));
  await assert.rejects(readFeed(source, 2026, { request: answer({ error: "no" }, false) }));
});
