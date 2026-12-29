// The one-way link between two suites: the business suite answers a read-only feed of one year's figures, the personal year overview asks for
// it. No files, no bank lines and nothing of the person ever goes the other way. Figures only, each row with the record it comes from.
import { PROFILE_RE } from "../../../shared/node/profile-store.mjs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fail } from "./model.mjs";

const MAX_ROWS = 5000;
const MAX_ANSWER = 2 * 1024 * 1024;
/** What the personal estimate needs of the business year; nothing else is sent. */
export const FIGURES = ["revenue", "costs", "profit", "investDeduction", "zelfstandigen", "starters", "mkb", "taxableProfit"];

/** The feed of one year from an overview (calc.mjs) and the invoice rows. Pure. */
export function yearFeed({ year, overview, data, invoices, today }) {
  if (!overview.supported) return { year, supported: false, asOf: today };
  const rows = [
    ...invoices.filter((i) => i.status !== "concept").map((i) => ({ source: "invoices", id: i.id, date: i.date, cents: i.revenue, kind: "revenue" })),
    ...data.income.map((r) => ({ source: "bookkeeping", id: r.id, date: r.date, cents: r.amountCents, kind: "income" })),
    ...data.expense.map((r) => ({ source: "bookkeeping", id: r.id, date: r.date, cents: r.amountCents, kind: "expense" })),
  ].filter((r) => r.date.startsWith(String(year))).slice(0, MAX_ROWS);
  return { year, supported: true, asOf: today, figures: Object.fromEntries(FIGURES.map((k) => [k, overview.figures[k]])), rows };
}

/** The feed token of this data folder, made on first use. */
export async function feedToken(dir) {
  const file = join(dir, "feed-token");
  const read = async () => (await readFile(file, "utf8").catch((e) => { if (e.code !== "ENOENT") throw e; return ""; })).trim();
  let token = await read();
  if (!/^[0-9a-f]{64}$/.test(token)) {
    await mkdir(dir, { recursive: true });
    try { await writeFile(file, randomBytes(32).toString("hex") + "\n", { mode: 0o600, flag: "wx" }); } catch (e) { if (e.code !== "EEXIST") throw e; }
    token = await read();
  }
  return token;
}

export function sameToken(given, token) {
  const a = Buffer.from(String(given || "")), b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Where the feed is asked: plain http only for this PC, else https. No path, query or user name is taken. "" clears the source. */
export function cleanSource(input) {
  const url = String(input?.url ?? "").trim(), token = String(input?.token ?? "").trim(), profile = String(input?.profile ?? "main").trim() || "main";
  if (!url) return null;
  let u; try { u = new URL(url); } catch { throw fail("The address is not valid"); }
  const local = ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname);
  if (u.protocol !== "https:" && !(u.protocol === "http:" && local)) throw fail("Use https, or http for this PC only");
  if (u.username || u.password || u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) throw fail("Give only the address, for example the one in the browser without a path");
  if (!/^[0-9a-f]{64}$/.test(token)) throw fail("The token is 64 characters from the business suite's Bookkeeping page");
  if (!PROFILE_RE.test(profile)) throw fail("Bad profile name");
  return { url: u.origin, token, profile };
}

/** Asks the business suite for one year. Throws when it can not be read. */
export async function readFeed(source, year, { request = fetch } = {}) {
  const r = await request(`${source.url}/bookkeeping/api/feed/year`, {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(4000),
    headers: { "Content-Type": "application/json", "x-bookkeeping-app": "1", "x-feed-token": source.token },
    body: JSON.stringify({ profile: source.profile, year }),
  });
  const text = await r.text();
  if (!r.ok || text.length > MAX_ANSWER) throw new Error(`the business suite answered ${r.status}`);
  const j = JSON.parse(text);
  if (j.year !== year || typeof j.supported !== "boolean" || (j.supported && !FIGURES.every((k) => Number.isSafeInteger(j.figures?.[k])))) throw new Error("the answer was not a year feed");
  return { year, supported: j.supported, asOf: String(j.asOf || ""), figures: j.supported ? Object.fromEntries(FIGURES.map((k) => [k, j.figures[k]])) : undefined, rows: Array.isArray(j.rows) ? j.rows.length : 0 };
}
