// Strict validation: only the listed fields, typed and bounded. Anything else is refused.
import { MIN_YEARS, ASSET_MIN, YEARS } from "./rules.mjs";

export const CATEGORIES = ["software", "hardware", "office", "phoneInternet", "travel", "education", "marketing", "insurance", "accountant", "materials", "representation", "bank", "other"];
const MAX_CENTS = 100_000_000_00;

export const fail = (message, status = 400) => Object.assign(new Error(message), { status });

export const isDay = (v) => typeof v === "string" && /^20\d\d-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v + "T00:00:00Z")) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v;

const text = (max, { required = false } = {}) => (v, name) => {
  if (v === undefined || v === null) v = "";
  if (typeof v !== "string" || v.length > max) throw fail(`${name}: text of at most ${max} characters`);
  const out = v.trim();
  if (required && !out) throw fail(`${name} is required`);
  return out;
};
const day = ({ optional = false } = {}) => (v, name) => {
  if (optional && (v === undefined || v === null || v === "")) return "";
  if (!isDay(v)) throw fail(`${name}: a date as yyyy-mm-dd`);
  return v;
};
const int = (min, max, fallback) => (v, name) => {
  if ((v === undefined || v === null) && fallback !== undefined) return fallback;
  if (!Number.isInteger(v) || v < min || v > max) throw fail(`${name}: a whole number from ${min} to ${max}`);
  return v;
};
const bool = (fallback) => (v, name) => {
  if (v === undefined) return fallback;
  if (typeof v !== "boolean") throw fail(`${name}: true or false`);
  return v;
};
const oneOf = (list) => (v, name) => { if (!list.includes(v)) throw fail(`${name}: not a known value`); return v; };

export const SHAPES = {
  expense: { date: day(), supplier: text(80, { required: true }), description: text(200), category: oneOf(CATEGORIES), amountCents: int(1, MAX_CENTS), businessPct: int(0, 100, 100), paidOn: day({ optional: true }) },
  income: { date: day(), customer: text(80, { required: true }), description: text(200), amountCents: int(1, MAX_CENTS), paidOn: day({ optional: true }), separate: bool(false) },
  asset: { date: day(), name: text(80, { required: true }), supplier: text(80), costCents: int(ASSET_MIN, MAX_CENTS), residualCents: int(0, MAX_CENTS, 0), years: int(MIN_YEARS, 30, MIN_YEARS), businessPct: int(0, 100, 100), kia: bool(true), disposedOn: day({ optional: true }), paidOn: day({ optional: true }) },
  trip: { date: day(), from: text(80, { required: true }), to: text(80, { required: true }), purpose: text(200, { required: true }), kmTenths: int(1, 100_000) },
  hours: { date: day(), minutes: int(1, 24 * 60), note: text(200, { required: true }) },
};
export const TYPES = Object.keys(SHAPES);
export const WITH_RECEIPT = ["expense", "asset"];

/** A clean record of the given type from untrusted input; throws 400 with the field's name. */
export function clean(type, input) {
  const shape = SHAPES[type];
  if (!shape) throw fail("Unknown record type");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw fail("No record");
  const extra = Object.keys(input).filter((k) => !(k in shape) && k !== "id" && k !== "receipt");
  if (extra.length) throw fail(`Unknown field: ${extra[0].slice(0, 30)}`);
  const out = Object.fromEntries(Object.entries(shape).map(([k, rule]) => [k, rule(input[k], k)]));
  if (type === "asset" && out.residualCents > out.costCents) throw fail("residualCents is more than the price");
  return out;
}

/** What only the owner knows about one year. */
export function cleanYear(year, input) {
  if (!YEARS.includes(year)) throw fail("Unsupported tax year");
  const b = input && typeof input === "object" ? input : {};
  return { starter: bool(false)(b.starter, "starter"), otherIncomeCents: int(0, MAX_CENTS, 0)(b.otherIncomeCents, "otherIncomeCents"), lijfrenteCents: int(0, MAX_CENTS, 0)(b.lijfrenteCents, "lijfrenteCents") };
}
