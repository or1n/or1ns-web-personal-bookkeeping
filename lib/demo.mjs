// Invented bookkeeping for the example profile "jane-doe". Nobody's real data.
import { emptyData } from "./store.mjs";

export function demoData(year = 2026) {
  const d = emptyData();
  let n = 0;
  const id = () => `00000000-0000-4000-9000-${String(++n).padStart(12, "0")}`;
  const on = (m, day) => `${year}-${String(m).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const add = (type, list) => d[type].push(...list.map((r) => ({ id: id(), ...r })));
  add("income", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((m) => ({ date: on(m, 5), customer: m % 2 ? "Voorbeeld BV" : "Proefbedrijf", description: "Voorbeeldopdracht", amountCents: 120000, paidOn: on(m, 19) })));
  add("expense", [
    { date: on(2, 3), supplier: "Voorbeeld Software", description: "Jaarabonnement", category: "software", amountCents: 14400, businessPct: 100, paidOn: on(2, 3) },
    { date: on(4, 12), supplier: "Voorbeeld Telecom", description: "Telefoon en internet", category: "phoneInternet", amountCents: 48000, businessPct: 60, paidOn: on(4, 14) },
    { date: on(11, 28), supplier: "Voorbeeld Cursus", description: "Vakcursus", category: "education", amountCents: 29500, businessPct: 100, paidOn: "" },
  ]);
  add("asset", [{ date: on(3, 15), name: "Laptop", supplier: "Voorbeeld Winkel", costCents: 165000, residualCents: 15000, years: 5, businessPct: 90, kia: true, disposedOn: "", paidOn: on(3, 15) }]);
  add("trip", [
    { date: on(3, 2), from: "Voorbeeldstad", to: "Proefdorp", purpose: "Klantgesprek", kmTenths: 420 },
    { date: on(9, 18), from: "Voorbeeldstad", to: "Proefdorp", purpose: "Oplevering", kmTenths: 420 },
  ]);
  add("hours", Array.from({ length: 44 }, (_, w) => ({ date: new Date(Date.UTC(year, 0, 9 + w * 7)).toISOString().slice(0, 10), minutes: 1680, note: "Weektotaal" })));
  d.years[year] = { starter: true, otherIncomeCents: 1500000, lijfrenteCents: 0 };
  d.tax[year] = { wageCents: 3200000, withheldCents: 620000, bankCents: 2500000, giftCents: 40000 };
  return d;
}
