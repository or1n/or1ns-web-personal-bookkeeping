// What the Personal hub may read from this app (docs: personal/hub/README.md). Read only; `folder` is one profile's data folder.
import { join } from "node:path";
import { readJsonFile } from "../../../shared/node/files.mjs";
import { searchList } from "../../../shared/js/text.mjs";

const SHOWN = { expense: (r) => [r.supplier, r.description], income: (r) => [r.customer, r.description], asset: (r) => [r.name, r.supplier], trip: (r) => [r.purpose, r.from, r.to], hours: (r) => [r.note] };
const CENTS = { expense: "amountCents", income: "amountCents", asset: "costCents" };
/** Search for the Personal hub: the titles of the matching records, newest first. Read only, declared fields. */
export async function search(folder, words, limit) {
  const data = await readJsonFile(join(folder, "bookkeeping.json"), null);
  const list = Object.entries(SHOWN).flatMap(([type, fields]) => (Array.isArray(data?.[type]) ? data[type] : []).map((r) => ({
    type, id: String(r.id), title: fields(r).filter(Boolean).slice(0, 2).join(" · "), date: String(r.date || ""), ...(CENTS[type] ? { cents: Number(r[CENTS[type]]) } : {}), hay: fields(r),
  })));
  return searchList(list, words, limit);
}
