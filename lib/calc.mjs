// The sums. Pure: records and rules in, figures in integer cents out. It prepares the return; it files nothing.
import { RULES, KOR_LIMIT, KOR_WARN_PCT, ASSET_MIN } from "./rules.mjs";

const pct = (cents, percent) => Math.round((cents * percent) / 100);
const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const inYear = (date, year) => date.slice(0, 4) === String(year);
const share = (cents, percent) => pct(cents, percent);

/** Straight-line write-off of an asset in one year (business share), month by month from the month of purchase. */
/** Business share written off up to and including month index m (year * 12 + month 0..11). */
export function writtenOff(a, m) {
  const bought = Number(a.date.slice(0, 4)) * 12 + Number(a.date.slice(5, 7)) - 1;
  const gone = a.disposedOn ? Number(a.disposedOn.slice(0, 4)) * 12 + Number(a.disposedOn.slice(5, 7)) - 1 : Infinity;
  const total = a.years * 12, base = a.costCents - a.residualCents;
  const months = Math.max(0, Math.min(total, Math.min(m, gone - 1) - bought + 1));
  return share(Math.round((base * months) / total), a.businessPct);
}

export function depreciation(a, year) {
  const gone = a.disposedOn ? Number(a.disposedOn.slice(0, 4)) * 12 + Number(a.disposedOn.slice(5, 7)) - 1 : Infinity;
  const before = writtenOff(a, year * 12 - 1), after = writtenOff(a, year * 12 + 11);
  const cost = share(a.costCents, a.businessPct);
  const here = Number(a.date.slice(0, 4)) <= year && (!a.disposedOn || Number(a.disposedOn.slice(0, 4)) > year);
  return { amount: after - before, valueStart: Number(a.date.slice(0, 4)) < year && gone >= year * 12 ? cost - before : 0, valueEnd: here ? cost - after : 0 };
}

/** Investment deduction over the year's total investment. */
export function kia(invested, k) {
  if (invested <= k.min || invested > k.end) return 0;
  if (invested <= k.pctTo) return pct(invested, k.pct);
  if (invested <= k.flatTo) return k.flat;
  return Math.max(0, k.flat - pct(invested - k.flatTo, k.phasePct));
}

export function boxOne(income, brackets) {
  let tax = 0, from = 0;
  for (const b of brackets) { if (income > from) tax += pct(Math.min(income, b.to) - from, b.pct); from = b.to; }
  return tax;
}
export const generalCredit = (income, a) => Math.max(0, a.max - pct(Math.max(0, income - a.from), a.pct));
export function labourCredit(work, rows) {
  if (work <= 0) return 0;
  const r = rows.find((x) => work <= x.to);
  return Math.max(0, r.base + pct(work - r.from, r.pct));
}

/** Income tax estimate (under state-pension age): box 1 minus the two credits; deductions in the top bracket count at bracket 2. */
export function incomeTax(r, { taxable, work, entrepreneurDeductions = 0 }) {
  const t = Math.max(0, taxable), top = r.brackets[1];
  const inTop = Math.max(0, Math.min(entrepreneurDeductions, t + entrepreneurDeductions - top.to));
  const gross = boxOne(t, r.brackets) + pct(inTop, r.brackets[2].pct - top.pct);
  return Math.max(0, gross - generalCredit(t, r.ahk) - labourCredit(work, r.ak));
}

/** Turnover against the KOR limit. */
export function korStatus(turnover) {
  const percent = Math.floor((turnover * 100) / KOR_LIMIT);
  return { turnover, limit: KOR_LIMIT, left: Math.max(0, KOR_LIMIT - turnover), percent, state: turnover > KOR_LIMIT ? "over" : percent >= KOR_WARN_PCT ? "near" : "ok" };
}

const nameKey = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const daysApart = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);

/**
 * "Other income" lines that are the payment of a sent invoice, so they must not count as revenue again:
 * same amount, and either the invoice number in the description or the same customer from 14 days before to 90 days after the invoice date.
 * An invoice takes at most one line; `separate: true` on a line says it is really something else.
 * @returns {Map<any, string>} income line -> invoice number
 */
export function duplicateIncome(invoices, income) {
  const out = new Map(), used = new Set();
  const lines = income.filter((r) => !r.separate);
  for (const byNumber of [true, false]) {
    for (const r of lines) {
      if (out.has(r)) continue;
      const hit = invoices.find((i) => !used.has(i) && i.status !== "concept" && (r.amountCents === i.total || r.amountCents === i.toPay) && (byNumber
        ? nameKey(i.number).length >= 4 && nameKey(r.description).includes(nameKey(i.number))
        : nameKey(r.customer) === nameKey(i.customer) && daysApart(i.date, r.date) >= -14 && daysApart(i.date, r.date) <= 90));
      if (hit) { used.add(hit); out.set(r, hit.number); }
    }
  }
  return out;
}

/** Effective status of an invoice on a given day. */
export function invoiceState(inv, today) {
  if (inv.status === "betaald") return "paid";
  if (inv.status === "concept") return "draft";
  return inv.due && inv.due < today ? "overdue" : "open";
}

/** Per customer: invoiced, paid and open, from invoices and income without an invoice. */
export function customers(invoices, income) {
  const map = new Map();
  const add = (name, amount, paid) => {
    const c = map.get(name) || { name, total: 0, paid: 0, open: 0, count: 0 };
    c.total += amount; c.count += 1; c[paid ? "paid" : "open"] += amount; map.set(name, c);
  };
  for (const i of invoices) if (i.status !== "concept") add(i.customer || "?", i.total, i.status === "betaald");
  for (const i of income) add(i.customer, i.amountCents, !!i.paidOn);
  return [...map.values()].sort((a, b) => b.total - a.total);
}

/**
 * The year's figures.
 * @param {{ year: number, data: any, invoices: any[], inputs: any, today: string }} o
 *   invoices: [{ id, number, date, due, status, customer, total, revenue }]; inputs: { starter, otherIncomeCents, lijfrenteCents }
 */
export function yearOverview({ year, data, invoices, inputs, today }) {
  const r = RULES[year];
  if (!r) return { year, supported: false };
  const sent = invoices.filter((i) => i.status !== "concept" && inYear(i.date, year));
  const twice = duplicateIncome(invoices, data.income);
  const income = data.income.filter((i) => !twice.has(i));
  const other = income.filter((i) => inYear(i.date, year));
  const revenue = sum(sent, (i) => i.revenue) + sum(other, (i) => i.amountCents);

  const expenses = data.expense.filter((e) => inYear(e.date, year));
  const byCategory = {};
  for (const e of expenses) byCategory[e.category] = (byCategory[e.category] || 0) + share(e.amountCents, e.businessPct);
  const costs = sum(Object.values(byCategory), (v) => v);
  const kmTenths = sum(data.trip.filter((t) => inYear(t.date, year)), (t) => t.kmTenths);
  const mileage = Math.round((kmTenths * r.kmCents) / 10);
  const assets = data.asset.map((a) => ({ a, d: depreciation(a, year) }));
  const writeOff = sum(assets, (x) => x.d.amount);
  const invested = sum(assets.filter((x) => x.a.kia && inYear(x.a.date, year)), (x) => share(x.a.costCents, x.a.businessPct));
  const investDeduction = kia(invested, r.kia);
  const profit = revenue - costs - mileage - writeOff - investDeduction;

  const minutes = sum(data.hours.filter((h) => inYear(h.date, year)), (h) => h.minutes);
  const meetsHours = minutes >= r.hours * 60;
  const starter = meetsHours && inputs.starter;
  // without the starter deduction the self-employed deduction cannot exceed the profit
  const zelfstandigen = !meetsHours ? 0 : starter ? r.zelfstandigenaftrek : Math.min(r.zelfstandigenaftrek, Math.max(0, profit));
  const starters = starter ? r.startersaftrek : 0;
  const deductions = zelfstandigen + starters;
  const mkb = pct(profit - deductions, r.mkbPct);
  const taxableProfit = profit - deductions - mkb;

  const otherIncome = inputs.otherIncomeCents, lijfrente = inputs.lijfrenteCents;
  const withBusiness = incomeTax(r, { taxable: otherIncome + taxableProfit - lijfrente, work: otherIncome + profit, entrepreneurDeductions: deductions + Math.max(0, mkb) });
  const without = incomeTax(r, { taxable: otherIncome, work: otherIncome });
  const zvwBase = Math.max(0, Math.min(taxableProfit, r.zvwMax - otherIncome));
  const zvw = pct(zvwBase, r.zvwPct);

  const openAtEnd = (date, paidOn) => date <= `${year}-12-31` && (!paidOn || paidOn > `${year}-12-31`);
  const debtors = sum(invoices.filter((i) => i.status !== "concept" && (i.status !== "betaald" ? i.date <= `${year}-12-31` : !!i.paidOn && openAtEnd(i.date, i.paidOn))), (i) => i.total)
    + sum(income.filter((i) => openAtEnd(i.date, i.paidOn)), (i) => i.amountCents);
  const creditors = sum(data.expense.filter((e) => openAtEnd(e.date, e.paidOn)), (e) => e.amountCents) + sum(data.asset.filter((a) => openAtEnd(a.date, a.paidOn)), (a) => a.costCents);

  const figures = {
    revenue, costs, byCategory, mileage, kmTenths, writeOff, invested, investDeduction, profit,
    minutes, hoursNeeded: r.hours, meetsHours, zelfstandigen, starters, mkb, mkbPct: r.mkbPct, taxableProfit,
    lijfrente, otherIncome, taxEstimate: withBusiness - without, zvwBase, zvw, zvwPct: r.zvwPct, kmCents: r.kmCents,
    assetsStart: sum(assets, (x) => x.d.valueStart), assetsEnd: sum(assets, (x) => x.d.valueEnd), debtors, creditors,
  };
  return { year, supported: true, figures, kor: korStatus(revenue), tips: tips(figures, r, { year, inputs, today }), checks: checks(figures, { data, sent, year, twice: [...twice.keys()].filter((r) => inYear(r.date, year)).length }), sources: r.status };
}

/** Legal ways to pay less that the numbers point at. Ids; the page words them. */
function tips(f, r, { year, inputs, today }) {
  const out = [];
  const running = today.slice(0, 4) === String(year);
  if (!f.meetsHours) out.push({ id: "hours", hours: Math.ceil((r.hours * 60 - f.minutes) / 60) });
  if (f.invested > 0 && f.invested <= r.kia.min) out.push({ id: "kiaNear", cents: r.kia.min - f.invested + 100 });
  if (running && f.invested === 0 && f.profit > 0) out.push({ id: "kiaPlan", cents: r.kia.min + 100 });
  if (f.meetsHours && !inputs.starter) out.push({ id: "starter" });
  if (f.profit > 0 && !inputs.lijfrenteCents) out.push({ id: "lijfrente" });
  if (!f.kmTenths) out.push({ id: "km" });
  out.push({ id: "private" });
  return out;
}

/** Things to look at before typing the figures over. */
function checks(f, { data, sent, year, twice }) {
  const out = [];
  if (twice) out.push({ id: "doubleIncome", n: twice });
  const big = data.expense.filter((e) => inYear(e.date, year) && e.amountCents >= ASSET_MIN && ["hardware", "office", "materials"].includes(e.category)).length;
  if (big) out.push({ id: "bigExpense", n: big });
  const noReceipt = [...data.expense, ...data.asset].filter((e) => inYear(e.date, year) && !e.receipt).length;
  if (noReceipt) out.push({ id: "noReceipt", n: noReceipt });
  const prepaid = sent.filter((i) => i.prepaid).length;
  if (prepaid) out.push({ id: "prepaid", n: prepaid });
  if (data.asset.some((a) => a.disposedOn && inYear(a.disposedOn, year))) out.push({ id: "disposed" });
  if (f.profit < 0) out.push({ id: "loss" });
  return out;
}
