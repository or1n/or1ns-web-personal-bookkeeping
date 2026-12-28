// The PDF of a saved government letter as the receipt of a purchase or asset: a paged list to pick from.
import { html } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, day } from "./ctx.mjs";

/** Opens the list for one record. */
export async function pickLetter(type, record, reload, page = 0) {
  try {
    const list = await call("/api/receipt/letters", { page });
    state.pick = { type, id: record.id, profile: state.profile, list };
  } catch (err) { toast(err.message, { tone: "warn" }); }
  reload(false);
}

async function attach(messageId, index, reload) {
  const { type, id } = state.pick;
  try {
    await call("/api/receipt/letter", { type, id, messageId, index });
    state.pick = null;
    toast(t("saved"));
  } catch (err) { toast(err.message, { tone: "warn" }); }
  await reload();
}

export function letterPicker(type, records, reload) {
  const pick = state.pick;
  const record = pick?.type === type && pick.profile === state.profile ? records.find((r) => r.id === pick.id) : null;
  if (!record) return "";
  const { items, page, pages } = pick.list;
  const turn = (to) => pickLetter(type, record, reload, to);
  return tileView(t("letters.title"), html`
    ${items.length ? html`<div class="table-wrap"><table class="ui-table"><thead><tr><th>${t("field.date")}</th><th>${t("letters.sender")}</th><th>${t("letters.subject")}</th><th>${t("action")}</th></tr></thead>
      <tbody>${items.map((l) => html`<tr><td>${day(l.date)}</td><td data-no-translate>${l.sender}</td><td data-no-translate>${l.subject}</td>
        <td><div class="cluster">${l.files.map((name, i) => html`<button class="btn btn--sm" type="button" title=${name} @click=${() => attach(l.messageId, i, reload)}>${t("letters.attach")}</button>`)}</div></td></tr>`)}</tbody></table></div>` : html`<p class="empty">${t("letters.none")}</p>`}
    <div class="cluster"><button class="btn btn--sm" type="button" ?disabled=${page <= 0} @click=${() => turn(page - 1)}>${t("letters.previous")}</button>
      <span class="small muted">${t("letters.page", { page: page + 1, pages })}</span>
      <button class="btn btn--sm" type="button" ?disabled=${page >= pages - 1} @click=${() => turn(page + 1)}>${t("letters.next")}</button>
      <button class="btn btn--sm btn--ghost" type="button" @click=${() => { state.pick = null; reload(false); }}>${t("stop")}</button></div>`, { sub: t("letters.sub") });
}
