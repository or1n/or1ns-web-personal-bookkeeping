// CSV for a bookkeeper or a spreadsheet: semicolons and a decimal comma (Dutch Excel), formulas defused.
import { centsText } from "../../../shared/js/money.mjs";
import { fail } from "./model.mjs";

const cell = (v) => {
  let s = String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(,\d+)?$/.test(s)) s = "'" + s;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const table = (head, lines) => [head, ...lines].map((l) => l.map(cell).join(";")).join("\r\n") + "\r\n";
const money = (c) => (c < 0 ? "-" : "") + centsText(Math.abs(c));
const yes = (v) => (v ? "ja" : "nee");

const KINDS = {
  invoices: ({ invoices }) => table(["nummer", "datum", "vervaldatum", "klant", "status", "betaald_op", "bedrag", "omzet"], invoices.map((i) => [i.number, i.date, i.due, i.customer, i.status, i.paidOn, money(i.total), money(i.revenue)])),
  income: ({ data }) => table(["datum", "klant", "omschrijving", "bedrag", "betaald_op"], data.income.map((r) => [r.date, r.customer, r.description, money(r.amountCents), r.paidOn])),
  expense: ({ data }) => table(["datum", "leverancier", "omschrijving", "categorie", "bedrag", "zakelijk_pct", "betaald_op", "bon"], data.expense.map((r) => [r.date, r.supplier, r.description, r.category, money(r.amountCents), r.businessPct, r.paidOn, r.receipt?.name])),
  asset: ({ data }) => table(["datum", "naam", "leverancier", "aanschaf", "restwaarde", "jaren", "zakelijk_pct", "kia", "verkocht_op", "bon"], data.asset.map((r) => [r.date, r.name, r.supplier, money(r.costCents), money(r.residualCents), r.years, r.businessPct, yes(r.kia), r.disposedOn, r.receipt?.name])),
  trip: ({ data }) => table(["datum", "van", "naar", "doel", "km"], data.trip.map((r) => [r.date, r.from, r.to, r.purpose, String(r.kmTenths / 10).replace(".", ",")])),
  hours: ({ data }) => table(["datum", "uren", "omschrijving"], data.hours.map((r) => [r.date, String(r.minutes / 60).replace(".", ","), r.note])),
  overview: ({ year, overview }) => table(["jaar", "post", "bedrag_of_waarde"], Object.entries(overview.figures).flatMap(([k, v]) => {
    if (k === "byCategory") return Object.entries(v).map(([c, n]) => [year, `kosten_${c}`, money(n)]);
    if (k === "meetsHours") return [[year, k, yes(v)]];
    if (["kmTenths", "minutes", "hoursNeeded", "mkbPct", "zvwPct", "kmCents"].includes(k)) return [[year, k, v]];
    return [[year, k, money(v)]];
  })),
};

export function toCsv(kind, ctx) {
  if (!KINDS[kind]) throw fail("Unknown export");
  const own = (list) => list.filter((r) => r.date.startsWith(String(ctx.year)));
  const data = ctx.data && Object.fromEntries(["income", "expense", "trip", "hours"].map((t) => [t, own(ctx.data[t])]).concat([["asset", ctx.data.asset]]));
  return KINDS[kind]({ ...ctx, data, invoices: own(ctx.invoices) });
}
