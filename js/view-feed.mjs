// The link between the suites: in the business books the token to hand out, in the year overview where the business figures come from.
import { html } from "/shared/js/view.mjs";
import { tileView } from "/shared/js/parts.mjs";
import { toast } from "/shared/js/feedback.mjs";
import { t } from "./i18n.mjs";
import { state, call, day } from "./ctx.mjs";

/** Business books on their own: say what the estimate is, and hand out the token on request. */
export function aloneView(redraw) {
  const show = async () => {
    try { state.feedToken = (await call("/api/feed/token")).token; redraw(); } catch (e) { toast(e.message, { tone: "warn" }); }
  };
  return html`<p class="callout callout--warn">${t("feed.alone")}</p>
    ${tileView(t("feed.shareTitle"), html`<p class="muted small">${t("feed.shareSub")}</p>
      ${state.feedToken ? html`<p><code data-no-translate>${state.feedToken}</code></p>` : html`<button class="btn btn--sm" type="button" @click=${show}>${t("feed.show")}</button>`}`, { cls: "no-print" })}`;
}

async function loadSource(redraw) {
  state.source = null;
  try { state.source = (await call("/api/source")).source; redraw(); } catch (e) { toast(e.message, { tone: "warn" }); }
}

/** The year overview: where the business result comes from, and how fresh it is. */
export function sourceView(from, redraw, changed) {
  if (state.sourceFor !== state.profile) { state.sourceFor = state.profile; queueMicrotask(() => loadSource(redraw)); }
  const save = async (e) => {
    e.preventDefault();
    const form = new FormData(e.target);
    try {
      state.source = (await call("/api/source", { source: { url: form.get("url"), token: form.get("token"), profile: form.get("profile") } })).source;
      toast(t("saved")); changed();
    } catch (err) { toast(err.message, { tone: "warn" }); }
  };
  const status = !from || from.kind === "here" ? t("feed.here") : from.fresh ? t("feed.fresh", { date: day(from.asOf) }) : from.asOf ? t("feed.stale", { date: day(from.asOf) }) : t("feed.missing");
  return tileView(t("feed.sourceTitle"), html`<p role="status">${status}</p>${from?.pay ? html`<p class="muted small">${t("feed.pay")}</p>` : ""}
    <form class="ui-form" @submit=${save}>
      <label class="field"><span class="field__label">${t("feed.url")}</span><input class="input" name="url" type="url" .value=${state.source?.url ?? ""}></label>
      <label class="field"><span class="field__label">${t("feed.token")}</span><input class="input" name="token" type="password" autocomplete="off"></label>
      <label class="field"><span class="field__label">${t("feed.profile")}</span><input class="input" name="profile" .value=${state.source?.profile ?? "main"}></label>
      <button class="btn btn--sm" type="submit">${t("save")}</button></form>`, { sub: t("feed.sourceSub"), cls: "no-print" });
}
