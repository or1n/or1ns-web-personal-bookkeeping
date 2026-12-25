import { test } from "node:test";
import assert from "node:assert/strict";
import { RULES } from "../lib/rules.mjs";
import { depreciation, kia, incomeTax, korStatus, yearOverview, customers, invoiceState } from "../lib/calc.mjs";
import { clean } from "../lib/model.mjs";
import { suggest } from "../lib/bank.mjs";
import { toCsv } from "../lib/export.mjs";
import { emptyData } from "../lib/store.mjs";

const inputs = { starter: false, otherIncomeCents: 0, lijfrenteCents: 0 };
const asset = { date: "2026-07-10", name: "Camera", costCents: 300000, residualCents: 0, years: 5, businessPct: 100, kia: true, disposedOn: "" };

test("depreciation runs per month from the month of purchase and ends at the residual value", () => {
  assert.equal(depreciation(asset, 2026).amount, 30000);
  assert.equal(depreciation(asset, 2027).amount, 60000);
  assert.equal(depreciation(asset, 2027).valueStart, 270000);
  const all = [2026, 2027, 2028, 2029, 2030, 2031].reduce((s, y) => s + depreciation(asset, y).amount, 0);
  assert.equal(all, 300000);
  assert.equal(depreciation(asset, 2025).amount, 0);
  assert.equal(depreciation({ ...asset, disposedOn: "2027-01-05" }, 2027).amount, 0);
});

test("investment deduction follows the 2026 table", () => {
  const k = RULES[2026].kia;
  assert.equal(kia(290000, k), 0);
  assert.equal(kia(290100, k), 81228);
  assert.equal(kia(10000000, k), 2007200);
  assert.equal(kia(13374600, k), 2007200 - 7560);
  assert.equal(kia(39823700, k), 0);
});

test("income tax: brackets and credits", () => {
  const r = RULES[2026];
  assert.equal(incomeTax(r, { taxable: 0, work: 0 }), 0);
  // 30,000 of profit: 10,725 gross, minus 3,115 - 6.398% x 264 and minus 5,300 + 1.95% x 4,155
  assert.equal(incomeTax(r, { taxable: 3000000, work: 3000000 }), 1072500 - (311500 - 1689) - (530000 + 8102));
});

test("KOR limit states", () => {
  assert.equal(korStatus(100000).state, "ok");
  assert.equal(korStatus(1700000).state, "near");
  assert.equal(korStatus(2000001).state, "over");
  assert.equal(korStatus(2000001).left, 0);
});

test("year overview: profit, hours, deductions, MKB and Zvw", () => {
  const data = emptyData();
  data.income.push({ date: "2026-02-01", customer: "A", amountCents: 3000000, paidOn: "2026-02-10" });
  data.expense.push({ date: "2026-03-01", amountCents: 100000, businessPct: 50, category: "software", paidOn: "" });
  data.trip.push({ date: "2026-03-02", kmTenths: 1000 });
  data.hours.push({ date: "2026-03-02", minutes: 1225 * 60 });
  const o = yearOverview({ year: 2026, data, invoices: [], inputs: { ...inputs, starter: true }, today: "2026-12-25" });
  const f = o.figures;
  assert.equal(f.profit, 3000000 - 50000 - 2500);
  assert.equal(f.zelfstandigen, 120000);
  assert.equal(f.starters, 212300);
  assert.equal(f.mkb, Math.round((2947500 - 332300) * 0.127));
  assert.equal(f.taxableProfit, f.profit - 332300 - f.mkb);
  assert.equal(f.zvw, Math.round(f.taxableProfit * 0.0485));
  assert.equal(f.creditors, 100000);
  assert.equal(o.kor.turnover, 3000000);
  data.hours.length = 0;
  assert.equal(yearOverview({ year: 2026, data, invoices: [], inputs, today: "2026-12-25" }).figures.zelfstandigen, 0);
  assert.equal(yearOverview({ year: 2031, data, invoices: [], inputs, today: "2026-12-25" }).supported, false);
});

test("invoice states, customers and drafts", () => {
  assert.equal(invoiceState({ status: "verstuurd", due: "2026-01-01" }, "2026-02-01"), "overdue");
  assert.equal(invoiceState({ status: "betaald" }, "2026-02-01"), "paid");
  const list = customers([{ status: "concept", customer: "A", total: 5 }, { status: "betaald", customer: "A", total: 100 }, { status: "verstuurd", customer: "A", total: 40 }], []);
  assert.deepEqual(list, [{ name: "A", total: 140, paid: 100, open: 40, count: 2 }]);
});

test("validation is strict", () => {
  const ok = { date: "2026-02-28", supplier: "Shop", category: "software", amountCents: 100 };
  assert.equal(clean("expense", ok).businessPct, 100);
  for (const bad of [{ ...ok, date: "2026-02-30" }, { ...ok, amountCents: 1.5 }, { ...ok, amountCents: -1 }, { ...ok, category: "x" }, { ...ok, supplier: "" }, { ...ok, extra: 1 }])
    assert.throws(() => clean("expense", bad), JSON.stringify(bad));
  assert.throws(() => clean("asset", { date: "2026-01-01", name: "x", costCents: 44999 }));
  assert.throws(() => clean("asset", { date: "2026-01-01", name: "x", costCents: 50000, years: 4 }));
  assert.throws(() => clean("nope", {}));
});

test("bank suggestions need the exact amount, prefer the invoice number and use a line once", () => {
  const lines = [{ key: "a:1", date: "2026-03-05", amount: 5000, name: "Someone", text: "" }, { key: "a:2", date: "2026-03-09", amount: 5000, name: "Voorbeeld BV", text: "2026-Q1-03-01" }];
  const open = [{ type: "invoice", id: "i", date: "2026-03-01", cents: 5000, party: "Voorbeeld BV", ref: "2026-Q1-03-01" }, { type: "expense", id: "e", date: "2026-03-01", cents: -5000, party: "Shop", ref: "" }];
  const got = suggest({ open, lines, used: new Set() });
  assert.equal(got.length, 1);
  assert.deepEqual([got[0].key, got[0].sure], ["a:2", true]);
  assert.equal(suggest({ open, lines, used: new Set(["a:1", "a:2"]) }).length, 0);
});

test("CSV defuses formulas and keeps the year", () => {
  const data = emptyData();
  data.expense.push({ date: "2026-01-02", supplier: "=cmd()", description: "a;b", category: "other", amountCents: 1250, businessPct: 100, paidOn: "" }, { date: "2025-01-02", supplier: "old", amountCents: 1 });
  const csv = toCsv("expense", { year: 2026, data, invoices: [] });
  assert.match(csv, /'=cmd\(\)/);
  assert.match(csv, /"a;b"/);
  assert.match(csv, /12,50/);
  assert.doesNotMatch(csv, /old/);
  assert.throws(() => toCsv("x", { year: 2026, data, invoices: [] }));
});
