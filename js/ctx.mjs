// What every part of the page shares: the profile, the year and the call to the server (always a POST body).
import { formatCents } from "/shared/js/money.mjs";
import { locale } from "./i18n.mjs";

export const HDR = { "Content-Type": "application/json", "x-bookkeeping-app": "1" };
export const state = { features: [], source: null, sourceFor: "", feedToken: "", profile: "main", demo: "jane-doe", tab: "overview", year: 2026, years: [2026], categories: [], data: null, edit: null, formKey: 0, pick: null, matches: null, period: "year", statement: null, tax: null };

export async function call(path, body = {}) {
  const r = await fetch(path, { method: "POST", headers: HDR, body: JSON.stringify({ profile: state.profile, ...body }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.error || "HTTP " + r.status), { status: r.status });
  return j;
}

export const eur = (c) => formatCents(c, locale());
export const day = (iso) => (iso ? new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso + "T00:00:00Z")) : "");
export const num = (n) => new Intl.NumberFormat(locale(), { maximumFractionDigits: 2 }).format(n);

/** Saves text or bytes as a file. */
export function download(name, type, part) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([part], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
