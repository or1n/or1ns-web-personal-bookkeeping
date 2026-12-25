// The year overview: KOR meter, the figures with their calculation, checks, tips, the year's own inputs and the export.
import { html, sty, repeat } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { parseCents, centsText } from "/shared/js/money.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, eur, num, download } from "./ctx.mjs";

const EXPORTS = ["overview", "invoices", "income", "expense", "asset", "trip", "hours"];
const exportName = (k) => t(`tabs.${k}`);

function how(id, f) {
  const hours = num(Math.floor(f.minutes / 6) / 10);
  return t(`calc.${id}`, {
    km: num(f.kmTenths / 10), rate: eur(f.kmCents), invested: eur(f.invested), revenue: eur(f.revenue), costs: eur(f.costs), mileage: eur(f.mileage), writeOff: eur(f.writeOff), kia: eur(f.investDeduction),
    hours, needed: num(f.hoursNeeded), answer: f.meetsHours ? t("hoursMet") : t("hoursNotMet"), percent: num(id === "zvw" ? f.zvwPct : f.mkbPct), base: eur(f.zvwBase),
    profit: eur(f.profit), zelf: eur(f.zelfstandigen), start: eur(f.starters), mkb: eur(f.mkb),
  });
}
const ORDER = ["revenue", "costs", "mileage", "writeOff", "investDeduction", "profit", "zelfstandigen", "starters", "mkb", "taxableProfit", "lijfrente", "taxEstimate", "zvw", "assetsStart", "assetsEnd", "debtors", "creditors"];

async function saveInputs(e, reload) {
  e.preventDefault();
  const form = new FormData(e.target);
  const amount = (k) => (String(form.get(k)).trim() ? parseCents(form.get(k)) : 0);
  const otherIncomeCents = amount("otherIncome"), lijfrenteCents = amount("lijfrente");
  if (otherIncomeCents === undefined || lijfrenteCents === undefined) return toast(t("invalidAmount"), { tone: "warn" });
  try { await call("/api/inputs", { year: state.year, inputs: { starter: form.get("starter") === "on", otherIncomeCents, lijfrenteCents } }); toast(t("saved")); await reload(); }
  catch (err) { toast(err.message, { tone: "warn" }); }
}

async function exportCsv(kind) {
  try { const r = await call("/api/export", { year: state.year, kind }); download(`${kind}-${state.year}.csv`, "text/csv;charset=utf-8", "﻿" + r.csv); }
  catch (err) { toast(err.message, { tone: "warn" }); }
}

/** @param {any} d @param {() => Promise<void>} reload */
export function yearView(d, reload) {
  const f = d.figures, kor = d.kor, unsure = Object.entries(d.sources).filter(([, s]) => s !== "official").map(([k]) => t(`ruleName.${k}`));
  const cats = Object.entries(f.byCategory).sort((a, b) => b[1] - a[1]);
  return html`
    ${tileView(t("korTitle"), html`
      <div class="meter" role="meter" aria-label=${t("korTitle")} aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.min(100, kor.percent)}><div class="meter__fill" ${sty(`width:${Math.min(100, kor.percent)}%`)}></div></div>
      <p>${t("korUsed", { turnover: eur(kor.turnover), limit: eur(kor.limit), percent: kor.percent, left: eur(kor.left) })}</p>
      <p class=${kor.state === "ok" ? "muted small" : "callout callout--warn"}>${t(`korState.${kor.state}`)}</p>`, { sub: t("korSub") })}
    ${tileView(t("figuresTitle"), html`
      <div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("item")}</th><th class="num">${t("amount")}</th><th>${t("how")}</th></tr></thead>
      <tbody>${ORDER.map((id) => html`<tr><td>${["profit", "taxableProfit"].includes(id) ? html`<strong>${t(`fig.${id}`)}</strong>` : t(`fig.${id}`)}</td><td class="num">${eur(f[id])}</td><td class="muted small">${how(id, f)}</td></tr>`)}</tbody></table></div>
      ${unsure.length ? html`<p class="muted small">${t("carried", { list: unsure.join(", ") })}</p>` : ""}
      <p class="callout">${t("notAdvice")}</p>`, { sub: t("figuresSub", { year: state.year }) })}
    ${cats.length ? tileView(t("byCategory"), html`<div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("category")}</th><th class="num">${t("amount")}</th></tr></thead><tbody>${cats.map(([c, v]) => html`<tr><td>${t(`cat.${c}`)}</td><td class="num">${eur(v)}</td></tr>`)}</tbody></table></div>`) : ""}
    ${d.checks.length ? tileView(t("checksTitle"), html`<ul>${d.checks.map((c) => html`<li>${t(`check.${c.id}`, { n: c.n })}</li>`)}</ul>`) : ""}
    ${tileView(t("tipsTitle"), html`<ul>${d.tips.map((x) => html`<li>${t(`tip.${x.id}`, { hours: x.hours, amount: eur(x.cents) })}</li>`)}</ul>`, { sub: t("tipsSub") })}
    ${tileView(t("inputsTitle"), repeat([`${state.profile}-${state.year}`], (k) => k, () => html`<form class="ui-form" @submit=${(e) => saveInputs(e, reload)}>
      <label class="check"><input type="checkbox" name="starter" .checked=${d.inputs.starter}> ${t("starter")}</label>
      <label class="field"><span class="field__label">${t("otherIncome")}</span><input class="input" name="otherIncome" inputmode="decimal" .value=${centsText(d.inputs.otherIncomeCents)}></label>
      <label class="field"><span class="field__label">${t("lijfrente")}</span><input class="input" name="lijfrente" inputmode="decimal" .value=${centsText(d.inputs.lijfrenteCents)}></label>
      <button class="btn btn--primary" type="submit">${t("save")}</button></form>`), { sub: t("inputsSub"), cls: "no-print" })}
    ${tileView(t("exportTitle"), html`<div class="cluster">${EXPORTS.map((k) => html`<button class="btn btn--sm" type="button" @click=${() => exportCsv(k)}>${t("csv", { what: exportName(k) })}</button>`)}<button class="btn btn--sm btn--primary" type="button" @click=${() => window.print()}>${t("print")}</button></div>`, { sub: t("exportSub"), cls: "no-print" })}`;
}
