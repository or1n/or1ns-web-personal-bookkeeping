// One form and one list for every kind of record: purchases, other income, assets, trips and hours.
import { html, repeat } from "/shared/js/view.mjs";
import { tileView, badge } from "/shared/js/parts.mjs";
import { parseCents, centsText } from "/shared/js/money.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, eur, day, num, download } from "./ctx.mjs";
import { letterPicker, pickLetter } from "./view-letters.mjs";

// [field, control, extra]
export const FIELDS = {
  expense: [["date", "date"], ["supplier", "text"], ["description", "text"], ["category", "category"], ["amountCents", "money"], ["businessPct", "int", 100], ["paidOn", "date", "optional"]],
  income: [["date", "date"], ["customer", "text"], ["description", "text"], ["amountCents", "money"], ["paidOn", "date", "optional"], ["separate", "bool", false]],
  asset: [["date", "date"], ["name", "text"], ["supplier", "text"], ["costCents", "money"], ["residualCents", "money", "zero"], ["years", "int", 5], ["businessPct", "int", 100], ["kia", "bool"], ["paidOn", "date", "optional"], ["disposedOn", "date", "optional"]],
  trip: [["date", "date"], ["from", "text"], ["to", "text"], ["purpose", "text"], ["kmTenths", "tenths"]],
  hours: [["date", "date"], ["minutes", "hours"], ["note", "text"]],
};
const OPTIONAL = new Set(["description"]);
const RECEIPT = new Set(["expense", "asset"]);
// the names the hub knows, offered while typing
const listOf = (type, k) => (k === "supplier" || k === "customer" ? "hub-parties" : type === "asset" && k === "name" ? "hub-products" : "");
const toNumber = (s) => { const n = Number(String(s).trim().replace(",", ".")); return String(s).trim() && Number.isFinite(n) && n >= 0 ? n : undefined; };

/** Form values to a record; returns [record, null] or [null, message]. */
export function readForm(type, form) {
  const out = {};
  for (const [k, kind, extra] of FIELDS[type]) {
    const raw = String(form.get(k) ?? "").trim();
    if (kind === "bool") out[k] = form.get(k) === "on";
    else if (kind === "money") { const c = raw ? parseCents(raw) : extra === "zero" ? 0 : undefined; if (c === undefined) return [null, "invalidAmount"]; out[k] = c; }
    else if (kind === "int" || kind === "tenths" || kind === "hours") { const n = toNumber(raw); if (n === undefined) return [null, "invalidNumber"]; out[k] = kind === "tenths" ? Math.round(n * 10) : kind === "hours" ? Math.round(n * 60) : n; }
    else out[k] = raw;
  }
  return [out, null];
}

const shown = (kind, v) => (kind === "money" ? centsText(v) : kind === "tenths" ? String(v / 10).replace(".", ",") : kind === "hours" ? String(v / 60).replace(".", ",") : String(v ?? ""));

function control(type, [k, kind, extra], value) {
  const required = kind !== "bool" && extra !== "optional" && extra !== "zero" && !OPTIONAL.has(k) && !(type === "asset" && k === "supplier");
  if (kind === "bool") return html`<label class="check"><input type="checkbox" name=${k} .checked=${value ?? extra ?? true}> ${t(`field.${k}`)}</label>`;
  const start = value === undefined ? (kind === "int" ? String(extra) : k === "date" ? new Date().toISOString().slice(0, 10) : "") : shown(kind, value);
  const input = kind === "category" ? html`<select class="select" name=${k}>${state.categories.map((c) => html`<option value=${c} ?selected=${c === (value ?? "other")}>${t(`cat.${c}`)}</option>`)}</select>`
    : html`<input class="input" name=${k} list=${listOf(type, k)} type=${kind === "date" ? "date" : "text"} inputmode=${kind === "money" || kind === "int" || kind === "tenths" || kind === "hours" ? "decimal" : "text"} maxlength=${k === "description" || k === "purpose" || k === "note" ? 200 : 80} ?required=${required} .value=${start}>`;
  return html`<label class="field"><span class="field__label">${t(`field.${k}`)}</span>${input}</label>`;
}

const toBase64 = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => no(r.error); r.readAsDataURL(file); });

async function submit(e, type, reload) {
  e.preventDefault();
  const form = new FormData(e.target), [record, problem] = readForm(type, form);
  if (problem) return toast(t(problem), { tone: "warn" });
  const file = /** @type {File | null} */ (form.get("receipt"));
  if (file && file.size > 8 * 1024 * 1024) return toast(t("tooBig"), { tone: "warn" });
  try {
    const saved = await call("/api/save", { type, record: state.edit ? { id: state.edit.id, ...record } : record });
    if (file && file.size) await call("/api/receipt", { type, id: saved.id, name: file.name, data: await toBase64(file) });
    state.edit = null; state.formKey++;
    toast(t("saved"));
  } catch (err) { toast(err.message, { tone: "warn" }); }
  await reload();
}

async function remove(type, r, reload) {
  if (!(await ask({ title: t("removeTitle"), text: t("removeText"), ok: t("remove"), cancel: t("cancel"), tone: "danger" }))) return;
  try { await call("/api/delete", { type, id: r.id }); if (state.edit?.id === r.id) state.edit = null; } catch (err) { toast(err.message, { tone: "warn" }); }
  await reload();
}

async function openReceipt(type, r) {
  try {
    const x = await call("/api/receipt/get", { type, id: r.id });
    download(x.name, x.type, Uint8Array.from(atob(x.data), (c) => c.charCodeAt(0)));
  } catch (err) { toast(err.message, { tone: "warn" }); }
}

const cellText = (kind, v) => (kind === "money" ? eur(v) : kind === "date" ? day(v) : kind === "category" ? t(`cat.${v}`) : kind === "tenths" ? num(v / 10) : kind === "hours" ? num(v / 60) : v);
const LIST = { expense: ["date", "supplier", "description", "category", "amountCents", "businessPct", "paidOn"], income: ["date", "customer", "description", "amountCents", "paidOn"], asset: ["date", "name", "costCents", "years", "businessPct", "paidOn"], trip: ["date", "from", "to", "purpose", "kmTenths"], hours: ["date", "minutes", "note"] };

export function recordsView(type, list, reload) {
  const kinds = Object.fromEntries(FIELDS[type].map(([k, kind]) => [k, kind]));
  const redraw = () => reload(false);
  const edit = state.edit;
  const formBody = repeat([`${type}-${edit?.id || "new"}-${state.formKey}`], (k) => k, () => html`<form class="ui-form" @submit=${(e) => submit(e, type, reload)}>
    <div class="ui-auto-grid">${FIELDS[type].map((f) => control(type, f, edit?.[f[0]]))}
    ${RECEIPT.has(type) ? html`<label class="field"><span class="field__label">${t("field.receipt")}</span><input class="input" type="file" name="receipt" accept="application/pdf,image/png,image/jpeg,image/webp"></label>` : ""}</div>
    <div class="cluster"><button class="btn btn--primary" type="submit">${edit ? t("change") : t("add")}</button>${edit ? html`<button class="btn btn--ghost" type="button" @click=${() => { state.edit = null; redraw(); }}>${t("stop")}</button>` : ""}</div>
  </form>`);
  return html`${tileView(t(`listTitle.${type}`), html`${formBody}
    ${list.length ? html`<div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr>${LIST[type].map((k) => html`<th class=${["money", "int", "tenths", "hours"].includes(kinds[k]) ? "num" : ""}>${t(`field.${k}`)}</th>`)}<th>${t("action")}</th></tr></thead>
    <tbody>${list.map((r) => html`<tr>${LIST[type].map((k) => html`<td class=${["money", "int", "tenths", "hours"].includes(kinds[k]) ? "num" : ""} data-no-translate>${cellText(kinds[k], r[k])}</td>`)}
      <td><div class="cluster">${r.receipt ? html`<button class="btn btn--sm" type="button" @click=${() => openReceipt(type, r)}>${t("receiptOpen")}</button>` : RECEIPT.has(type) ? badge("!", "warn") : ""}
      ${RECEIPT.has(type) && state.profile !== state.demo ? html`<button class="btn btn--sm btn--ghost" type="button" @click=${() => pickLetter(type, r, reload)}>${t("letters.button")}</button>` : ""}
      <button class="btn btn--sm btn--ghost" type="button" @click=${() => { state.edit = r; redraw(); }}>${t("edit")}</button><button class="btn btn--sm btn--ghost" type="button" @click=${() => remove(type, r, reload)}>${t("remove")}</button></div></td></tr>`)}</tbody></table></div>` : html`<p class="empty">${t("empty")}</p>`}`, { sub: t(`listSub.${type}`) })}${letterPicker(type, list, reload)}`;
}
