// Invoices and payments: who owes what, mark paid, and payments the bank export suggests.
import { html } from "/shared/js/view.mjs";
import { tileView, badge } from "/shared/js/parts.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, eur, day } from "./ctx.mjs";

const TONE = { draft: "muted", open: "info", overdue: "bad", paid: "good" };

async function setPaid(type, id, paidOn, reload, key) {
  try { await call("/api/paid", { type, id, paidOn, ...(key ? { key } : {}) }); toast(t("saved")); } catch (err) { toast(err.message, { tone: "warn" }); }
  await reload();
}
async function askPaid(i, reload) {
  const when = await ask({ title: t("paidTitle"), ok: t("ok"), cancel: t("cancel"), input: { label: t("paidOn"), type: "date", value: new Date().toISOString().slice(0, 10) } });
  if (when) await setPaid("invoice", i.id, String(when), reload);
}
async function find(reload) {
  try { state.matches = await call("/api/match"); } catch (err) { toast(err.message, { tone: "warn" }); }
  await reload(false);
}

export function invoicesView(d, reload) {
  const m = state.matches;
  return html`
    ${tileView(t("invoicesTitle"), html`
      <p><a class="link-btn" href="/invoices/?profile=${state.profile}">${t("openInvoices")}</a></p>
      ${d.invoices.length ? html`<div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("number")}</th><th>${t("date")}</th><th>${t("due")}</th><th>${t("customer")}</th><th class="num">${t("amount")}</th><th>${t("status")}</th><th>${t("action")}</th></tr></thead>
      <tbody>${d.invoices.map((i) => html`<tr><td data-no-translate>${i.number}</td><td>${day(i.date)}</td><td>${day(i.due)}</td><td data-no-translate>${i.customer}</td><td class="num">${eur(i.total)}</td>
        <td>${badge(t(`state.${i.state}`), TONE[i.state])} ${i.paidOn ? day(i.paidOn) : ""}</td>
        <td>${i.state === "draft" ? "" : i.state === "paid" ? html`<button class="btn btn--sm btn--ghost" type="button" @click=${() => setPaid("invoice", i.id, "", reload)}>${t("markOpen")}</button>` : html`<button class="btn btn--sm" type="button" @click=${() => askPaid(i, reload)}>${t("markPaid")}</button>`}</td></tr>`)}</tbody></table></div>` : html`<p class="empty">${t("empty")}</p>`}`, { sub: t("invoicesSub") })}
    ${tileView(t("bankTitle"), html`
      <p class="no-print"><button class="btn btn--sm" type="button" @click=${() => find(reload)}>${t("findPayments")}</button></p>
      ${!m ? "" : !m.bank ? html`<p class="empty">${t("noBank")}</p>` : !m.suggestions.length ? html`<p class="empty">${t("noMatches")}</p>` : html`<div class="table-wrap table-wrap--all"><table class="ui-table"><tbody>${m.suggestions.map((s) => html`<tr>
        <td data-no-translate>${s.party} ${s.ref}</td><td class="num">${eur(s.cents)}</td><td>${day(s.paidOn)} <span data-no-translate>${s.bankName}</span></td><td>${badge(t(s.sure ? "sure" : "unsure"), s.sure ? "good" : "warn")}</td>
        <td><button class="btn btn--sm" type="button" @click=${async () => { state.matches = { ...m, suggestions: m.suggestions.filter((x) => x !== s) }; await setPaid(s.type, s.id, s.paidOn, reload, s.key); }}>${t("confirm")}</button></td></tr>`)}</tbody></table></div>`}`, { sub: t("bankSub") })}
    ${d.customers.length ? tileView(t("customersTitle"), html`<div class="table-wrap table-wrap--all"><table class="ui-table"><thead><tr><th>${t("customer")}</th><th class="num">${t("count")}</th><th class="num">${t("total")}</th><th class="num">${t("paid")}</th><th class="num">${t("open")}</th></tr></thead>
      <tbody>${d.customers.map((c) => html`<tr><td data-no-translate>${c.name}</td><td class="num">${c.count}</td><td class="num">${eur(c.total)}</td><td class="num">${eur(c.paid)}</td><td class="num">${eur(c.open)}</td></tr>`)}</tbody></table></div>`, { sub: t("customersSub") }) : ""}`;
}
