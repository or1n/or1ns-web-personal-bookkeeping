// Bookkeeping: the page shell, the year and the tabs. The server does the sums (lib/); the page asks and draws.
import { html, draw, fresh, live } from "/shared/js/view.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast, initFeedback } from "/shared/js/feedback.mjs";
import { showPageError } from "/shared/js/data-states.mjs";
import { applyStatic } from "/shared/js/i18n-app.mjs";
import { t } from "./i18n.mjs";
import { state, call, HDR } from "./ctx.mjs";
import { yearView } from "./view-year.mjs";
import { invoicesView } from "./view-invoices.mjs";
import { recordsView } from "./view-records.mjs";
import { statementView } from "./view-statement.mjs";
import { taxView } from "./view-tax.mjs";

const TABS = ["overview", "statement", "tax", "invoices", "expense", "income", "asset", "trip", "hours"];
const $ = (s) => /** @type {any} */ (document.querySelector(s));
let seq = 0, busy = false;

/** Reads the year again (fetch = false only redraws). */
async function load(fetchData = true) {
  if (!fetchData) return render();
  const mine = ++seq;
  busy = true; render();
  try {
    const data = await call("/api/year", { year: state.year });
    if (mine !== seq) return;   // a newer request is on its way
    state.data = data;
    state.statement = null; state.tax = null;
    $("#page-error")?.remove();
  } catch (e) { if (mine !== seq) return; showPageError(e, { message: t("couldNotLoad"), host: undefined, onRetry: () => load() }); }
  busy = false; render();
}

function render() {
  const d = state.data, tab = state.tab;
  const body = !d ? "" : tab === "overview" ? yearView(d, load) : tab === "statement" ? statementView(render) : tab === "tax" ? taxView(render) : tab === "invoices" ? invoicesView(d, load) : recordsView(tab, d.records[tab], load);
  draw(html`<div class="stack">
    ${state.profile === state.demo ? html`<section class="ui-card ui-card--pad no-print"><p>${t("demoNote")} <button class="btn btn--sm" type="button" @click=${() => goProfile("main")}>${t("startOwn")}</button></p></section>` : ""}
    <section class="ui-card ui-card--pad no-print"><div class="filters cluster"><label class="field"><span class="field__label">${t("year")}</span><select class="select" .value=${live(String(state.year))} @change=${(e) => { state.year = Number(e.target.value); state.edit = null; state.matches = null; state.data = null; state.statement = null; state.tax = null; load(); }}>${state.years.map((y) => html`<option value=${y} ?selected=${y === state.year}>${y}</option>`)}</select></label></div></section>
    <nav class="tabs" aria-label=${t("title")}>${TABS.map((id) => html`<button type="button" class=${`tab${id === tab ? " is-active" : ""}`} aria-current=${id === tab ? "page" : "false"} @click=${() => { state.tab = id; state.edit = null; render(); }}>${t(`tabs.${id}`)}</button>`)}</nav>
    ${busy ? html`<div role="status"><span class="small muted">${t("loading")}</span><div class="meter meter--indeterminate"><div class="meter__fill"></div></div></div>` : ""}
    ${body}</div>`, $("#app"));
}

function goProfile(name) { const u = new URL(location.href); u.searchParams.set("profile", name); location.href = u.href; }

async function start() {
  initFeedback?.();
  const info = await fetch("/api/profiles").then((r) => r.json());
  Object.assign(state, { demo: info.demo, years: info.years, categories: info.categories });
  const now = new Date().getFullYear();
  state.year = info.years.includes(now) ? now : info.years.at(-1);
  const asked = new URLSearchParams(location.search).get("profile");
  state.profile = asked && info.profiles.includes(asked) ? asked : info.default;
  const pick = $("#profile-pick");
  fresh(html`${info.profiles.map((n) => html`<option value=${n} ?selected=${n === state.profile}>${n}</option>`)}`, pick);
  pick.addEventListener("change", () => goProfile(pick.value));
  $("#profile-new").addEventListener("click", async () => {
    const name = await ask({ title: t("newProfile"), cancel: t("cancel"), input: { label: t("name"), value: "", placeholder: "jane" } });
    if (!name) return;
    const r = await fetch("/api/profiles", { method: "POST", headers: HDR, body: JSON.stringify({ name: String(name) }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) goProfile(j.name); else toast(j.error || "HTTP " + r.status, { tone: "warn" });
  });
  const relabel = () => { applyStatic(t); document.title = t("title"); render(); };
  addEventListener("suite:prefs", relabel);
  relabel();
  await load();
}
start().catch((e) => showPageError(e, { message: t("couldNotLoad") }));
