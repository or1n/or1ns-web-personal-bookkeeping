// The yearly income tax estimate: what you type from your statements, the server's sums, documents and deadline.
import { html, repeat } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { parseCents, centsText } from "/shared/js/money.mjs";
import { printReport } from "/shared/js/report-sheet.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, eur, day } from "./ctx.mjs";
import { sourceView } from "./view-feed.mjs";

const GROUPS = {
  work: ["wageCents", "withheldCents", "prepaidCents"],
  deductions: ["lijfrenteCents", "giftCents", "periodicGiftCents", "culturalCents", "medicalCents", "medicalRaisedCents", "travelCents", "ownHomeCents", "otherDeductionCents"],
  box3: ["bankCents", "investCents", "debtCents"],
};

async function load(redraw) {
  const key = String(state.year);
  state.tax = { key };
  try { const data = await call("/api/incometax", { year: state.year }); if (state.tax?.key !== key) return; state.tax = { key, data }; }
  catch (e) { toast(e.message, { tone: "warn" }); state.tax = { key, error: e.message }; }
  redraw();
}

async function save(e, redraw) {
  e.preventDefault();
  const form = new FormData(e.target), inputs = { form: String(form.get("form")), child: form.get("child") === "on" };
  for (const k of Object.values(GROUPS).flat()) {
    const raw = String(form.get(k)).trim(), cents = raw ? parseCents(raw) : 0;
    if (cents === undefined) return toast(t("invalidAmount"), { tone: "warn" });
    inputs[k] = cents;
  }
  const actual = String(form.get("actualReturnCents")).trim();
  if (actual) {
    const cents = parseCents(actual.replace(/^-/, ""));
    if (cents === undefined) return toast(t("invalidAmount"), { tone: "warn" });
    inputs.actualReturnCents = actual.startsWith("-") ? -cents : cents;
  }
  try { await call("/api/incometax/save", { year: state.year, inputs }); toast(t("saved")); await load(redraw); }
  catch (err) { toast(err.message, { tone: "warn" }); }
}

const signed = (c) => (c === undefined ? "" : (c < 0 ? "-" : "") + centsText(Math.abs(c)));

function figures(d) {
  const winst = d.business.form === "winst";
  return [
    [t("tax.field.wageCents"), eur(d.inputs.wageCents)],
    [t(winst ? "tax.resultWinst" : "tax.resultRow"), eur(d.business.result)],
    [t("tax.businessTaxable"), eur(d.business.taxable)],
    [t("tax.gifts"), eur(d.gifts)], [t("tax.medical"), eur(d.medical)],
    [t("tax.box1"), eur(d.box1)], [t("tax.box3Income"), eur(d.box3Income)], [t("tax.total"), eur(d.total)],
    [t("tax.box1Tax"), eur(d.box1Tax)], [t("tax.box3Tax"), eur(d.box3Tax)],
    [t("tax.general"), eur(d.credits.general)], [t("tax.labour"), eur(d.credits.labour)], [t("tax.combination"), eur(d.credits.combination)],
    [t("tax.tax"), eur(d.tax)], [t("tax.paid"), eur(d.paid)],
  ];
}
const outcome = (d) => [t(d.balance >= 0 ? "tax.payable" : "tax.refund"), eur(Math.abs(d.balance))];

function pdf(d) {
  printReport({
    file: `${t("tax.file")}-${d.year}`, title: t("tax.title", { year: d.year }), meta: t("tax.deadline", { date: day(d.deadline) }), callout: t("tax.estimate"), calloutFirst: true,
    sections: [
      { title: t("tax.figures"), full: true, table: { head: [t("item"), t("amount")], rows: [...figures(d), [t("tax.zvw"), eur(d.zvw)]], foot: outcome(d), num: [1] } },
      { title: t("tax.documents"), full: true, table: { head: [t("item")], rows: d.documents.map((id) => [t(`tax.doc.${id}`)]) } },
    ],
    footer: t("tax.checked", { date: day(d.checked) }),
  });
}

const field = (k, value) => html`<label class="field"><span class="field__label">${t(`tax.field.${k}`)}</span><input class="input" name=${k} inputmode="decimal" .value=${value}></label>`;

export function taxView(redraw) {
  if (state.tax?.key !== String(state.year)) queueMicrotask(() => load(redraw));
  const d = state.tax?.data;
  const source = sourceView(d?.from, redraw, () => load(redraw));
  if (!d) return tileView(t("tax.figures"), html`<p role="status" class="muted">${state.tax?.error || t("loading")}</p>`);
  if (!d.supported) return html`${d.missing === "feed" ? "" : tileView(t("tax.figures"), html`<p class="empty">${t("tax.unsupported")}</p>`)}${source}`;
  const [label, amount] = outcome(d);
  return html`
    ${source}
    ${tileView(t("tax.figures"), html`<p class="callout callout--warn">${t("tax.estimate")}</p>
      <p><strong>${label}: ${amount}</strong></p><p>${t("tax.zvw")}: ${eur(d.zvw)}</p><p>${t("tax.deadline", { date: day(d.deadline) })}</p>
      <div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("item")}</th><th class="num">${t("amount")}</th></tr></thead><tbody>${figures(d).map(([a, b]) => html`<tr><td>${a}</td><td class="num">${b}</td></tr>`)}</tbody></table></div>
      ${d.running ? html`<p class="muted small">${t("tax.running")}</p>` : ""}${d.provisional ? html`<p class="muted small">${t("tax.provisional")}</p>` : ""}
      <p class="muted small">${t("tax.scope")}</p>
      <p class="muted small">${t("tax.checked", { date: day(d.checked) })} ${Object.values(d.sources).map((url, i) => html`<a class="link-btn" href=${url} target="_blank" rel="noopener noreferrer">${t("tax.source", { n: i + 1 })}</a> `)}</p>
      <p class="no-print"><button class="btn btn--sm btn--primary" type="button" @click=${() => pdf(d)}>${t("print")}</button></p>`, { sub: t("tax.figuresSub", { year: d.year }) })}
    ${tileView(t("tax.inputs"), repeat([`${state.profile}-${d.year}`], (k) => k, () => html`<form class="ui-form" @submit=${(e) => save(e, redraw)}>
      <label class="field"><span class="field__label">${t("tax.form")}</span><select class="select" name="form">${["row", "winst"].map((v) => html`<option value=${v} ?selected=${v === d.inputs.form}>${t(`tax.formName.${v}`)}</option>`)}</select></label>
      <p class="muted small">${t("tax.formHelp")}</p>
      ${Object.entries(GROUPS).map(([group, keys]) => html`<h3>${t(`tax.group.${group}`)}</h3><div class="ui-auto-grid">${keys.map((k) => field(k, centsText(d.inputs[k])))}${group === "box3" ? field("actualReturnCents", signed(d.inputs.actualReturnCents)) : ""}</div>`)}
      <label class="check"><input type="checkbox" name="child" .checked=${d.inputs.child}> ${t("tax.child")}</label>
      <button class="btn btn--primary" type="submit">${t("save")}</button></form>`), { sub: t("tax.inputsSub"), cls: "no-print" })}
    ${tileView(t("tax.documents"), html`<ul>${d.documents.map((id) => html`<li><label class="check"><input type="checkbox"> ${t(`tax.doc.${id}`)}</label></li>`)}</ul>`, { sub: t("tax.documentsSub") })}`;
}
