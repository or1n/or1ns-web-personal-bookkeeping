// Suggests which bank line paid which invoice or purchase, from the Finance app's database (opened read-only).
// A suggestion only: nothing is marked paid until the person confirms it.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";

const DAY = 86_400_000;
const shift = (date, days) => new Date(Date.parse(date + "T00:00:00Z") + days * DAY).toISOString().slice(0, 10);
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");

/** @returns {{ key: string, date: string, amount: number, name: string, text: string }[] | null} null when there is no bank data */
export function bankLines(file) {
  if (!existsSync(file)) return null;
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    return db.prepare("SELECT account, seq, date, amount, name, description, paymentRef FROM tx WHERE currency = 'EUR' ORDER BY date DESC LIMIT 20000").all()
      .map((t) => ({ key: `${t.account}:${t.seq}`, date: String(t.date), amount: Number(t.amount), name: String(t.name), text: `${t.description} ${t.paymentRef}` }));
  } finally { db.close(); }
}

/**
 * @param {{ open: { type: string, id: string, date: string, cents: number, party: string, ref: string }[], lines: any[], used: Set<string> }} o
 *   cents is positive for money in (invoice, income) and negative for money out (purchase, asset).
 */
export function suggest({ open, lines, used }) {
  const taken = new Set(used), out = [];
  for (const item of open) {
    const early = item.cents > 0 ? 0 : 7;
    let best = null;
    for (const l of lines) {
      if (taken.has(l.key) || l.amount !== item.cents || l.date < shift(item.date, -early) || l.date > shift(item.date, 120)) continue;
      const hay = norm(l.name + l.text);
      const byRef = norm(item.ref).length >= 4 && hay.includes(norm(item.ref));
      const byName = norm(item.party).length >= 4 && hay.includes(norm(item.party));
      const score = (byRef ? 4 : 0) + (byName ? 2 : 0) + 1;
      if (!best || score > best.score || (score === best.score && l.date < best.line.date)) best = { line: l, score };
    }
    if (!best) continue;
    taken.add(best.line.key);
    out.push({ type: item.type, id: item.id, party: item.party, ref: item.ref, cents: Math.abs(item.cents), paidOn: best.line.date, key: best.line.key, bankName: best.line.name, sure: best.score >= 3 });
  }
  return out;
}
