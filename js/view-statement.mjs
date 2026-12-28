// Income statement and balance overview for a period; the server does the sums, the report prints as PDF.
import { html } from "/shared/js/view.mjs";
import { choiceFilter } from "/shared/js/choice-filter.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { printReport } from "/shared/js/report-sheet.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, eur, day } from "./ctx.mjs";

const PERIODS = ["year", "q1", "q2", "q3", "q4", "m01", "m02", "m03", "m04", "m05", "m06", "m07", "m08", "m09", "m10", "m11", "m12"];
const monthName = (p) => new Intl.DateTimeFormat(document.documentElement.lang || "en", { month: "long", timeZone: "UTC" }).format(new Date(Date.UTC(state.year, Number(p.slice(1)) - 1, 1)));
const periodName = (p) => (p === "year" ? t("pl.wholeYear") : p[0] === "q" ? t("pl.quarter", { n: p[1] }) : monthName(p));

function rows(s) {
  const p = s.pl, b = s.balance;
  return {
    pl: [[t("pl.invoiced"), eur(p.invoiced)], [t("pl.otherIncome"), eur(p.otherIncome)], [t("pl.revenue"), eur(p.revenue)],
      ...Object.entries(p.byCategory).map(([c, v]) => [t(`cat.${c}`), eur(v)]), [t("fig.mileage"), eur(p.mileage)], [t("fig.writeOff"), eur(p.writeOff)], [t("pl.totalCosts"), eur(p.totalCosts)]],
    plFoot: [t("pl.result"), eur(p.result)],
    assets: [[t("pl.fixedAssets"), eur(b.fixedAssets)], [t("pl.debtors"), eur(b.debtors)], [t("pl.totalAssets"), eur(b.totalAssets)]],
    debts: [[t("pl.creditors"), eur(b.creditors)], [t("pl.equity"), eur(b.equity)]],
    debtsFoot: [t("pl.totalDebts"), eur(b.creditors + b.equity)],
  };
}

async function load(redraw) {
  const key = `${state.year}-${state.period}`;
  state.statement = { key };
  try { const data = await call("/api/statement", { year: state.year, period: state.period }); if (state.statement?.key !== key) return; state.statement = { key, data }; }
  catch (e) { toast(e.message, { tone: "warn" }); state.statement = { key, error: e.message }; }
  redraw();
}

function pdf(s) {
  const r = rows(s), head = [t("item"), t("amount")];
  printReport({
    file: `${t("pl.file")}-${state.year}-${state.period}`, title: t("pl.title"), subtitle: `${periodName(state.period)} ${state.year} (${day(s.from)} - ${day(s.to)})`, meta: t("pl.kor"),
    sections: [
      { title: t("pl.statement"), full: true, table: { head, rows: r.pl, foot: r.plFoot, num: [1] } },
      { title: t("pl.assets"), table: { head, rows: r.assets, num: [1] } },
      { title: t("pl.debts"), table: { head, rows: r.debts, foot: r.debtsFoot, num: [1] } },
    ],
    footer: t("pl.note"),
  });
}

const table = (lines, foot) => html`<div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("item")}</th><th class="num">${t("amount")}</th></tr></thead>
  <tbody>${lines.map(([a, b]) => html`<tr><td>${a}</td><td class="num">${b}</td></tr>`)}${foot ? html`<tr><td><strong>${foot[0]}</strong></td><td class="num"><strong>${foot[1]}</strong></td></tr>` : ""}</tbody></table></div>`;

export function statementView(redraw) {
  if (state.statement?.key !== `${state.year}-${state.period}`) queueMicrotask(() => load(redraw));
  const s = state.statement?.data;
  const pick = html`<div class="cluster no-print">${choiceFilter({ label: t("pl.period"), inline: true, multi: false, chosen: [state.period], options: PERIODS.map((p) => ({ value: p, label: periodName(p) })), onChange: ([p]) => { if (!p) return; state.period = p; redraw(); } })}
    ${s?.supported ? html`<button class="btn btn--sm btn--primary" type="button" @click=${() => pdf(s)}>${t("print")}</button>` : ""}</div>`;
  if (!s) return tileView(t("pl.statement"), html`${pick}<p role="status" class="muted">${state.statement?.error || t("loading")}</p>`);
  const r = rows(s);
  return html`${tileView(t("pl.statement"), html`${pick}${table(r.pl, r.plFoot)}${s.duplicates ? html`<p class="callout">${t("check.doubleIncome", { n: s.duplicates })}</p>` : ""}`, { sub: t("pl.statementSub") })}
    ${tileView(t("pl.balance"), html`<h3>${t("pl.assets")}</h3>${table(r.assets)}<h3>${t("pl.debts")}</h3>${table(r.debts, r.debtsFoot)}<p class="muted small">${t("pl.note")}</p>`, { sub: t("pl.balanceSub", { date: day(s.to) }) })}`;
}
