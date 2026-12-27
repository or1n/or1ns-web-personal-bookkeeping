// Statement, double counting and income tax estimate, on invented figures.
import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateIncome, yearOverview } from "../lib/calc.mjs";
import { statement } from "../lib/statement.mjs";
import { incomeTaxOverview, box3, cleanTax } from "../lib/incometax.mjs";
import { TAX_RULES } from "../lib/incometax-rules.mjs";
import { emptyData } from "../lib/store.mjs";

const invoice = { id: "i", number: "2026-001", date: "2026-03-01", status: "betaald", customer: "Voorbeeld BV", total: 100000, toPay: 100000, revenue: 100000, paidOn: "2026-03-20" };
const books = (data, invoices = [], year = 2026) => yearOverview({ year, data, invoices, inputs: { starter: false, otherIncomeCents: 0, lijfrenteCents: 0 }, today: "2027-01-02" });
const tax = (saved, data = emptyData()) => incomeTaxOverview({ year: 2026, books: books(data), yearInputs: { otherIncomeCents: 0, lijfrenteCents: 0 }, saved, today: "2027-01-02" });

test("an invoice payment entered as other income counts once", () => {
  const line = { date: "2026-03-20", customer: "voorbeeld bv", description: "", amountCents: 100000, paidOn: "2026-03-20" };
  const data = emptyData();
  data.income.push(line, { ...line });   // one invoice takes one line only
  assert.equal(duplicateIncome([invoice], data.income).size, 1);
  assert.equal(books(data, [invoice]).figures.revenue, 200000);
  data.income.length = 1;
  assert.equal(books(data, [invoice]).figures.revenue, 100000);
  data.income[0] = { ...line, separate: true };
  assert.equal(books(data, [invoice]).figures.revenue, 200000);
  assert.equal(duplicateIncome([invoice], [{ ...line, customer: "other", description: "factuur 2026-001" }]).size, 1);
  assert.equal(duplicateIncome([invoice], [{ ...line, date: "2026-09-01" }]).size, 0);
});

test("statement periods add up to the year and the balance balances", () => {
  const data = emptyData();
  data.expense.push({ date: "2026-05-01", category: "software", amountCents: 10000, businessPct: 50, paidOn: "" });
  data.asset.push({ date: "2026-03-15", costCents: 165000, residualCents: 15000, years: 5, businessPct: 90, kia: true, disposedOn: "", paidOn: "2026-03-15" });
  data.trip.push({ date: "2026-02-01", kmTenths: 1000 });
  const of = (period) => statement({ year: 2026, period, data, invoices: [invoice] });
  const year = of("year"), quarters = ["q1", "q2", "q3", "q4"].map(of);
  assert.equal(quarters.reduce((s, q) => s + q.pl.result, 0), year.pl.result);
  const f = books(data, [invoice]).figures;
  assert.equal(year.pl.result, f.profit + f.investDeduction);
  assert.equal(of("m03").balance.debtors, 0);
  assert.equal(year.balance.totalAssets, year.balance.creditors + year.balance.equity);
  assert.equal(of("m02").to, "2026-02-28");
  assert.equal(of("x").supported, false);
});

test("box 3: allowance, debts and a lower actual return", () => {
  const r = TAX_RULES[2026].box3, v = { bankCents: 10_000_000, investCents: 0, debtCents: 0 };
  const full = box3(r, v);
  assert.equal(full.income, Math.round((128000 * (10_000_000 - 5_935_700)) / 10_000_000));
  assert.equal(full.tax, Math.round(full.income * 0.36));
  assert.equal(box3(r, { ...v, bankCents: 5_000_000 }).tax, 0);
  assert.equal(box3(r, { ...v, actualReturnCents: -100 }).income, 0);
});

test("wage only: box 1 minus credits against the tax withheld", () => {
  const o = tax({ wageCents: 3_000_000, withheldCents: 500_000 });
  assert.equal(o.box1Tax, Math.round(3_000_000 * 0.3575));
  assert.equal(o.credits.general, 311500 - Math.round((3_000_000 - 2_973_600) * 0.06398));
  assert.equal(o.credits.labour, 530000 + Math.round((3_000_000 - 2_584_500) * 0.0195));
  assert.equal(o.balance, o.tax - 500_000);
  assert.equal(o.deadline, "2027-05-01");
});

test("gift and healthcare thresholds", () => {
  const o = tax({ wageCents: 3_000_000, giftCents: 100_000, medicalCents: 100_000 });
  assert.equal(o.gifts, 100_000 - 30_000);
  assert.equal(o.medical, 100_000 - 49_500);
  assert.equal(tax({ wageCents: 3_000_000, giftCents: 900_000 }).gifts, 300_000);
});

test("other work versus entrepreneur", () => {
  const data = emptyData();
  data.income.push({ date: "2026-02-01", customer: "A", amountCents: 1_000_000, paidOn: "" });
  const row = tax({ wageCents: 3_000_000 }, data), winst = tax({ wageCents: 3_000_000, form: "winst" }, data);
  assert.equal(row.business.taxable, 1_000_000);
  assert.equal(winst.business.taxable, 873_000);
  assert.equal(row.zvw, 48_500);
  assert.ok(winst.tax < row.tax);
});

test("typed input is strict", () => {
  assert.throws(() => cleanTax({ wageCents: -1 }));
  assert.throws(() => cleanTax({ form: "x" }));
  assert.deepEqual(cleanTax({ unknown: 1 }), {});
});
