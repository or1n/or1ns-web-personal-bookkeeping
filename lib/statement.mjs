// Income statement (winst-en-verliesrekening) and a simple balance overview for a year, quarter or month. Pure; integer cents.
import { writtenOff, duplicateIncome } from "./calc.mjs";
import { RULES } from "./rules.mjs";

export const PERIODS = ["year", "q1", "q2", "q3", "q4", ...Array.from({ length: 12 }, (_, i) => `m${String(i + 1).padStart(2, "0")}`)];

const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
const share = (cents, percent) => Math.round((cents * percent) / 100);
const two = (n) => String(n).padStart(2, "0");

/** First and last day of a period, with the month numbers (1..12). */
export function periodRange(year, period) {
  const [first, last] = period === "year" ? [1, 12] : period[0] === "q" ? [Number(period[1]) * 3 - 2, Number(period[1]) * 3] : [Number(period.slice(1)), Number(period.slice(1))];
  return { first, last, from: `${year}-${two(first)}-01`, to: new Date(Date.UTC(year, last, 0)).toISOString().slice(0, 10) };
}

export function statement({ year, period, data, invoices }) {
  const r = RULES[year];
  if (!r || !PERIODS.includes(period)) return { year, period, supported: false };
  const { first, last, from, to } = periodRange(year, period);
  const inPeriod = (x) => x.date >= from && x.date <= to;
  const twice = duplicateIncome(invoices, data.income);
  const income = data.income.filter((x) => !twice.has(x));

  const invoiced = sum(invoices.filter((i) => i.status !== "concept" && inPeriod(i)), (i) => i.revenue);
  const otherIncome = sum(income.filter(inPeriod), (x) => x.amountCents);
  const revenue = invoiced + otherIncome;
  const byCategory = {};
  for (const e of data.expense.filter(inPeriod)) byCategory[e.category] = (byCategory[e.category] || 0) + share(e.amountCents, e.businessPct);
  const costs = sum(Object.values(byCategory), (v) => v);
  const mileage = Math.round((sum(data.trip.filter(inPeriod), (t) => t.kmTenths) * r.kmCents) / 10);
  const writeOff = sum(data.asset, (a) => writtenOff(a, year * 12 + last - 1) - writtenOff(a, year * 12 + first - 2));
  const totalCosts = costs + mileage + writeOff;

  // the balance on the last day of the period; an item without a paid date on an invoice marked paid counts as paid
  const unpaid = (x) => x.date <= to && (!x.paidOn || x.paidOn > to);
  const fixedAssets = sum(data.asset.filter((a) => a.date <= to && !(a.disposedOn && a.disposedOn <= to)), (a) => share(a.costCents, a.businessPct) - writtenOff(a, year * 12 + last - 1));
  const debtors = sum(invoices.filter((i) => i.status !== "concept" && i.date <= to && (i.status !== "betaald" || (!!i.paidOn && i.paidOn > to))), (i) => i.total)
    + sum(income.filter(unpaid), (x) => x.amountCents);
  const creditors = sum(data.expense.filter(unpaid), (e) => e.amountCents) + sum(data.asset.filter(unpaid), (a) => a.costCents);

  return {
    year, period, supported: true, from, to,
    pl: { invoiced, otherIncome, revenue, byCategory, costs, mileage, writeOff, totalCosts, result: revenue - totalCosts },
    balance: { fixedAssets, debtors, totalAssets: fixedAssets + debtors, creditors, equity: fixedAssets + debtors - creditors },
    duplicates: [...twice.keys()].filter(inPeriod).length,
  };
}
