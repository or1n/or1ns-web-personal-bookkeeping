// Bookkeeping: the page shell, the year and the tabs. The server does the sums (lib/); the page asks and draws.
import { choiceFilter } from "/shared/js/choice-filter.mjs";
import { html, draw, fresh } from "/shared/js/view.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast, initFeedback } from "/shared/js/feedback.mjs";
import { showPageError } from "/shared/js/data-states.mjs";
import { hubNames } from "/shared/js/hub-names.mjs";
import { applyStatic } from "/shared/js/i18n-app.mjs";
import { t } from "./i18n.mjs";
import { state, call, HDR } from "./ctx.mjs";
import { yearView } from "./view-year.mjs";
import { invoicesView } from "./view-invoices.mjs";
import { recordsView } from "./view-records.mjs";
import { statementView } from "./view-statement.mjs";
import { taxView } from "./view-tax.mjs";
import { aloneView } from "./view-feed.mjs";

const ALL_TABS = ["overview", "statement", "tax", "invoices", "expense", "income", "asset", "trip", "hours"];
/** The business books have every tab but the personal tax; the year overview has only that. */
const tabs = () => (state.features.includes("yearTax") ? ["tax"] : ALL_TABS.filter((id) => id !== "tax"));
const isYear = () => state.features.includes("yearTax");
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
  const d = state.data;
  if (!tabs().includes(state.tab)) state.tab = tabs()[0];
  const tab = state.tab;
  const body = !d ? "" : tab === "overview" ? yearView(d, load) : tab === "statement" ? statementView(render) : tab === "tax" ? taxView(render) : tab === "invoices" ? invoicesView(d, load) : recordsView(tab, d.records[tab], load);
  draw(html`<div class="stack">
    ${state.profile === state.demo ? html`<section class="ui-card ui-card--pad no-print"><p>${t("demoNote")} <button class="btn btn--sm" type="button" @click=${() => goProfile("main")}>${t("startOwn")}</button></p></section>` : ""}
    <section class="ui-card ui-card--pad no-print">${choiceFilter({ label: t("year"), multi: false, chosen: [String(state.year)], options: state.years.map((y) => ({ value: String(y), label: String(y) })),
      onChange: ([y]) => { if (!y) return; state.year = Number(y); state.edit = null; state.matches = null; state.data = null; state.statement = null; state.tax = null; load(); } })}</section>
    <nav class="tabs" aria-label=${t("title")}>${tabs().map((id) => html`<button type="button" class=${`tab${id === tab ? " is-active" : ""}`} aria-current=${id === tab ? "page" : "false"} @click=${() => { state.tab = id; state.edit = null; render(); }}>${t(`tabs.${id}`)}</button>`)}</nav>
    ${busy ? html`<div role="status"><span class="small muted">${t("loading")}</span><div class="meter meter--indeterminate"><div class="meter__fill"></div></div></div>` : ""}
    ${d && !isYear() && tab === "overview" ? aloneView(render) : ""}
    ${body}</div>`, $("#app"));
}

function goProfile(name) { const u = new URL(location.href); u.searchParams.set("profile", name); location.href = u.href; }

async function start() {
  initFeedback?.();
  const info = await fetch("/api/profiles").then((r) => r.json());
  Object.assign(state, { features: info.features ?? [], demo: info.demo, years: info.years, categories: info.categories });
  const now = new Date().getFullYear();
  state.year = info.years.includes(now) ? now : info.years.at(-1);
  const asked = new URLSearchParams(location.search).get("profile");
  state.profile = asked && info.profiles.includes(asked) ? asked : info.default;
  hubNames(() => state.profile);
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
  if (isYear()) { $("h1[data-i18n]").dataset.i18n = "titleYear"; $(".brand__sub[data-i18n]").dataset.i18n = "taglineYear"; }
  const relabel = () => { applyStatic(t); document.title = t(isYear() ? "titleYear" : "title"); render(); };
  addEventListener("suite:prefs", relabel);
  relabel();
  await load();
}
start().catch((e) => showPageError(e, { message: t("couldNotLoad") }));
