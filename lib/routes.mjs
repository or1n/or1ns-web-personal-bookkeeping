// The API. Everything is a POST with a JSON body, so no name or amount ever stands in a URL (and so never in a log).
import { chosenProfile } from "../../../shared/node/active-profile.mjs";
import { dirname } from "node:path";
import { PROFILE_RE } from "../../../shared/node/profile-store.mjs";
import { randomUUID } from "node:crypto";
import { stat, readFile } from "node:fs/promises";
import { inside, readIndex } from "../../finance/lib/letters.mjs";
import { createRouteTable } from "../../../shared/node/route-table.mjs";
import { s as sc } from "../../../shared/node/schema.mjs";
import { computeTotals, addDays } from "../../../mono-backoffice/apps/invoices/js/calc.mjs";
import { clean, cleanYear, isDay, fail, TYPES, WITH_RECEIPT, CATEGORIES } from "./model.mjs";
import { yearOverview, invoiceState, customers, duplicateIncome } from "./calc.mjs";
import { statement, PERIODS } from "./statement.mjs";
import { incomeTaxOverview, cleanTax } from "./incometax.mjs";
import { YEARS } from "./rules.mjs";
import { suggest, bankLines } from "./bank.mjs";
import { demoData } from "./demo.mjs";
import { cleanSource, feedToken, readFeed, sameToken, yearFeed } from "./feed.mjs";
import { MAX_RECORDS, MAX_RECEIPT } from "./store.mjs";
import { toCsv } from "./export.mjs";

export const DEMO = "jane-doe";
const UPLOAD_LIMIT = 12 * 1024 * 1024;
const LIST_MAX = 5000;
const PICK_PAGE = 15;

const cents = (euros) => Math.round(euros * 100);
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/** The part of an invoice the books need. */
export function invoiceRow(inv, now = today()) {
  const t = computeTotals({ ...inv, regels: inv.regels || [] });
  const date = isDay(inv.datum) ? inv.datum : "";
  const row = {
    id: inv.id, number: String(inv.nummer || ""), date, due: date ? addDays(date, inv.betaaltermijn) : "",
    status: ["concept", "verstuurd", "betaald"].includes(inv.status) ? inv.status : "concept",
    customer: String(inv.naar?.naam || ""), total: cents(t.totaal), toPay: cents(t.teBetalen), prepaid: t.verrekend > 0,
    revenue: cents(inv.kor ? t.totaal : t.netto), paidOn: isDay(inv.betaaldOp) ? inv.betaaldOp : "",
  };
  return { ...row, state: invoiceState(row, now) };
}

/** @param {{ send: (res: any, status: number, body: any, type?: string) => void, store: any,
 *   invoices: { profiles: () => Promise<string[]>, read: (p: string) => Promise<any[]>, setPaid: (p: string, id: string, paidOn: string) => Promise<void> },
 *   bankFile: (profile: string) => string, lettersDir: string, features?: string[], dataDir?: string,
 *   wages?: (profile: string, year: number) => { wageCents: number, withheldCents: number } | null, request?: typeof fetch }} o
 *   features: "books" answers the year feed; "yearTax" has the personal income tax estimate, which may ask another suite's feed. */
export function createRoutes({ send, store, invoices, bankFile, lettersDir, features = ["books", "yearTax"], dataDir = "", wages = () => null, request }) {
  const tax = features.includes("yearTax");
  /** A business on its own knows nothing of the person's other income. */
  const inputsFor = (year, saved) => ({ ...cleanYear(year, saved), ...(tax ? {} : { otherIncomeCents: 0, lijfrenteCents: 0 }) });
  const table = createRouteTable();
  const profiles = async () => ["main", ...[...new Set([...(await invoices.profiles()), ...(await store.profiles()), DEMO])].filter((n) => n !== "main").sort()];
  let demoMade = null;
  const ensureDemo = () => (demoMade ??= store.exists(DEMO) ? Promise.resolve() : store.change(DEMO, (d) => Object.assign(d, demoData())));
  const profileOf = async (name) => {
    if (typeof name !== "string" || !PROFILE_RE.test(name)) throw fail("Bad profile name");
    if (!(await profiles()).includes(name)) throw fail("No such profile", 404);
    if (name === DEMO) await ensureDemo();
    return name;
  };
  const yearOf = (y) => { if (!YEARS.includes(y)) throw fail("Unsupported tax year"); return y; };
  const rows = async (profile) => (await invoices.read(profile)).map((i) => invoiceRow(i)).filter((i) => i.date);
  const typeOf = (type) => { if (!TYPES.includes(type)) throw fail("Unknown record type"); return type; };
  const find = (data, type, id) => { const r = data[typeOf(type)].find((x) => x.id === id); if (!r) throw fail("Not found", 404); return r; };

  const answer = async (res, fn) => {
    try { return send(res, 200, await fn()); }
    // our own errors carry a status and a plain text; anything else must not put stored data into an answer or the log
    catch (e) { const known = Number(e?.status) >= 400; return send(res, known ? e.status : 500, { error: known ? e.message : "Something went wrong" }); }
  };
  const post = (path, summary, fields, run, extra = {}) => table.add({
    method: "POST", path, summary, body: sc.object({ profile: sc.string({ max: 31 }), ...fields }), ...extra,
    handler: (_req, res, c) => answer(res, async () => run(await profileOf(c.body.profile), c.body)),
  });
  const any = sc.optional(sc.any());
  const id = sc.string({ max: 64 });

  table.add({ method: "GET", path: "/api/profiles", summary: "Profile names, the default one and the supported tax years.", handler: async (_req, res) => answer(res, async () => {
    const list = await profiles();
    const own = store.exists("main") || (await invoices.read("main")).length > 0;
    return { features, profiles: list, default: (dataDir ? chosenProfile(dirname(dataDir)) : null) ?? (own ? "main" : DEMO), demo: DEMO, years: YEARS, categories: CATEGORIES };
  }) });
  table.add({ method: "POST", path: "/api/profiles", summary: "Create an empty profile { name }.", body: sc.object({ name: sc.string({ max: 60 }) }), handler: async (_req, res, c) => answer(res, async () => {
    const name = c.body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 31);
    if (!PROFILE_RE.test(name)) throw fail("Give the profile a name with letters or digits");
    if ((await profiles()).includes(name) && name !== "main") throw fail("That profile exists", 409);
    await store.create(name);
    return { ok: true, name };
  }) });

  post("/api/year", "Everything the page shows for one tax year.", { year: sc.int({}) }, async (profile, b) => {
    const year = yearOf(b.year), data = await store.read(profile), all = await rows(profile);
    const inputs = inputsFor(year, data.years[year]);
    const inYear = (r) => r.date.startsWith(String(year));
    const newest = (list) => [...list].sort((a, z) => z.date.localeCompare(a.date)).slice(0, LIST_MAX);
    const records = Object.fromEntries(TYPES.map((t) => [t, newest(t === "asset" ? data.asset : data[t].filter(inYear))]));
    // open invoices of earlier years stay visible until paid
    const shown = newest(all.filter((i) => inYear(i) || i.state === "open" || i.state === "overdue"));
    const twice = duplicateIncome(all, data.income);
    return { ...yearOverview({ year, data, invoices: all, inputs, today: today() }), inputs, records, invoices: shown, customers: customers(all.filter(inYear), records.income.filter((x) => !twice.has(x))) };
  });

  post("/api/statement", "Income statement and balance overview for a year, quarter or month.", { year: sc.int({}), period: sc.string({ max: 4 }) }, async (profile, b) => {
    const year = yearOf(b.year);
    if (!PERIODS.includes(b.period)) throw fail("Unknown period");
    return statement({ year, period: b.period, data: await store.read(profile), invoices: await rows(profile) });
  });

  /** The business year: from the other suite when a source is set (its last answer when it can not be reached), else from the books here. */
  const businessOf = async (profile, data, year, yearInputs) => {
    if (!data.source) return { books: yearOverview({ year, data, invoices: await rows(profile), inputs: yearInputs, today: today() }), from: { kind: "here" } };
    try {
      const got = await readFeed(data.source, year, { request });
      if (JSON.stringify(data.feed[year]) !== JSON.stringify(got)) await store.change(profile, (d) => { d.feed[year] = got; return true; });
      return { books: got, from: { kind: "feed", asOf: got.asOf, fresh: true } };
    } catch {
      const last = data.feed[year];
      return last ? { books: last, from: { kind: "feed", asOf: last.asOf, fresh: false } } : { books: null, from: { kind: "feed", asOf: "", fresh: false } };
    }
  };
  const taxOverview = async (profile, year) => {
    const data = await store.read(profile), yearInputs = cleanYear(year, data.years[year]);
    const { books: business, from } = await businessOf(profile, data, year, yearInputs);
    if (!business) return { year, supported: false, missing: "feed", from };
    // payslips and annual statements fill in wage and tax withheld until you type your own
    const pay = wages(profile, year), saved = { ...(pay ? { wageCents: pay.wageCents, withheldCents: pay.withheldCents } : {}), ...data.tax[year] };
    const out = incomeTaxOverview({ year, books: business, yearInputs, saved, today: today() });
    return { ...out, from: { ...from, pay: !!pay && data.tax[year]?.wageCents === undefined } };
  };
  if (tax) post("/api/incometax", "The income tax estimate for one year.", { year: sc.int({}) }, (profile, b) => taxOverview(profile, yearOf(b.year)));
  if (tax) post("/api/incometax/save", "Save what you typed from your annual statements.", { year: sc.int({}), inputs: any }, (profile, b) => {
    const year = yearOf(b.year), inputs = cleanTax(b.inputs);
    return store.change(profile, (d) => { d.tax[year] = inputs; return { ok: true }; });
  });

  if (tax) post("/api/source", "Where the business figures come from: another suite's address, token and profile; no address = the books here.", { source: any }, async (profile, b) => {
    if (b.source !== undefined) {
      const source = cleanSource(b.source);
      await store.change(profile, (d) => { d.source = source; d.feed = {}; return true; });
    }
    const s = (await store.read(profile)).source;
    return { source: s ? { url: s.url, profile: s.profile, hasToken: true } : null };
  });

  if (features.includes("books")) {
    post("/api/feed/token", "The token another suite needs to read this suite's year feed.", {}, async () => ({ token: await feedToken(dataDir) }));
    table.add({ method: "POST", path: "/api/feed/year", summary: "Read-only figures of one business year, for the holder of the feed token.", body: sc.object({ profile: sc.string({ max: 31 }), year: sc.int({}) }),
      handler: async (req, res, c) => {
        if (!sameToken(req.headers["x-feed-token"], await feedToken(dataDir))) return send(res, 403, { error: "Wrong feed token" });
        return answer(res, async () => {
          const profile = await profileOf(c.body.profile), year = yearOf(c.body.year), data = await store.read(profile), all = await rows(profile);
          return yearFeed({ year, data, invoices: all, today: today(), overview: yearOverview({ year, data, invoices: all, inputs: inputsFor(year, data.years[year]), today: today() }) });
        });
      } });
  }

  post("/api/inputs", "What only you know about a year: starter deduction, other income, annuity premium.", { year: sc.int({}), inputs: any }, (profile, b) => {
    const year = yearOf(b.year), inputs = cleanYear(year, b.inputs);
    return store.change(profile, (d) => { d.years[year] = inputs; return { ok: true }; });
  });

  post("/api/save", "Add or change one record.", { type: sc.string({ max: 10 }), record: any }, (profile, b) => {
    const type = typeOf(b.type), record = clean(type, b.record), given = b.record.id;
    return store.change(profile, (d) => {
      if (given) {
        const old = find(d, type, given), i = d[type].indexOf(old);
        d[type][i] = { id: old.id, ...record, ...(old.receipt ? { receipt: old.receipt } : {}) };
        return { ok: true, id: old.id };
      }
      if (d[type].length >= MAX_RECORDS) throw fail("Too many records", 413);
      const made = randomUUID();
      d[type].push({ id: made, ...record });
      return { ok: true, id: made };
    });
  });

  post("/api/delete", "Remove one record (the attached file stays in the receipts folder).", { type: sc.string({ max: 10 }), id }, (profile, b) => store.change(profile, (d) => {
    const old = find(d, b.type, b.id);
    d[b.type].splice(d[b.type].indexOf(old), 1);
    delete d.links[b.id];
    return { ok: true };
  }));

  const needsReceipt = (type) => { if (!WITH_RECEIPT.includes(type)) throw fail("This record takes no receipt"); };
  post("/api/receipt", "Attach a PDF or picture (base64) to a purchase or asset.", { type: sc.string({ max: 10 }), id, name: sc.string({ max: 200 }), data: sc.string({ max: UPLOAD_LIMIT }) }, async (profile, b) => {
    needsReceipt(b.type);
    find(await store.read(profile), b.type, b.id);
    const receipt = await store.putReceipt(profile, b.data, b.name);
    return store.change(profile, (d) => { find(d, b.type, b.id).receipt = receipt; return { ok: true }; });
  }, { limit: UPLOAD_LIMIT });
  post("/api/receipt/get", "The attached file of a record, as base64.", { type: sc.string({ max: 10 }), id }, async (profile, b) => {
    needsReceipt(b.type);
    const receipt = find(await store.read(profile), b.type, b.id).receipt;
    return { data: await store.getReceipt(profile, receipt), name: receipt.name, type: receipt.type };
  });

  // government letters saved from the Berichtenbox: their PDFs can serve as receipts; nothing is read into the books
  const ownLetters = async (profile) => { if (profile === DEMO) throw fail("The example profile takes no letters", 409); return (await readIndex(lettersDir)).map((l) => ({ ...l, pdfs: l.files.filter((f) => /\.pdf$/i.test(f)) })).filter((l) => l.pdfs.length); };
  post("/api/receipt/letters", "One page of saved government letters that have a PDF, newest first.", { page: sc.int({ min: 0, max: 1000 }) }, async (profile, b) => {
    const all = (await ownLetters(profile)).sort((a, z) => z.date.localeCompare(a.date));
    const pages = Math.max(1, Math.ceil(all.length / PICK_PAGE)), page = Math.min(b.page, pages - 1);
    return { page, pages, items: all.slice(page * PICK_PAGE, (page + 1) * PICK_PAGE).map(({ messageId, date, sender, subject, pdfs }) => ({ messageId, date, sender, subject, files: pdfs.map((f) => f.split("/").at(-1)) })) };
  });
  post("/api/receipt/letter", "Attach the PDF of a saved government letter to a purchase or asset.", { type: sc.string({ max: 10 }), id, messageId: sc.string({ max: 200 }), index: sc.int({ min: 0, max: 20 }) }, async (profile, b) => {
    needsReceipt(b.type);
    find(await store.read(profile), b.type, b.id);
    const rel = (await ownLetters(profile)).find((l) => l.messageId === b.messageId)?.pdfs[b.index];
    if (!rel) throw fail("No such file", 404);
    const path = inside(lettersDir, rel), info = await stat(path).catch(() => null);
    if (!info) throw fail("No such file", 404);
    if (info.size > MAX_RECEIPT) throw fail("A receipt is at most 8 MB", 413);
    const receipt = await store.putReceipt(profile, (await readFile(path)).toString("base64"), rel.split("/").at(-1));
    return store.change(profile, (d) => { find(d, b.type, b.id).receipt = receipt; return { ok: true }; });
  });

  post("/api/paid", "Mark an invoice, income line, purchase or asset paid on a day ('' = not paid).", { type: sc.string({ max: 10 }), id, paidOn: sc.string({ max: 10 }), key: sc.optional(sc.string({ max: 80 })) }, async (profile, b) => {
    if (b.paidOn && !isDay(b.paidOn)) throw fail("paidOn: a date as yyyy-mm-dd");
    if (b.type === "invoice") await invoices.setPaid(profile, b.id, b.paidOn);
    else if (!["income", "expense", "asset"].includes(b.type)) throw fail("Unknown record type");
    return store.change(profile, (d) => {
      if (b.type !== "invoice") find(d, b.type, b.id).paidOn = b.paidOn;
      if (b.paidOn && b.key) d.links[b.id] = b.key; else delete d.links[b.id];
      return { ok: true };
    });
  });

  post("/api/match", "Bank lines that look like the payment of something still open.", {}, async (profile) => {
    const lines = bankLines(bankFile(profile));
    if (!lines) return { bank: false, suggestions: [] };
    const data = await store.read(profile);
    const open = [
      ...(await rows(profile)).filter((i) => i.status === "verstuurd").map((i) => ({ type: "invoice", id: i.id, date: i.date, cents: i.toPay, party: i.customer, ref: i.number })),
      ...data.income.filter((r) => !r.paidOn).map((r) => ({ type: "income", id: r.id, date: r.date, cents: r.amountCents, party: r.customer, ref: "" })),
      ...data.expense.filter((r) => !r.paidOn).map((r) => ({ type: "expense", id: r.id, date: r.date, cents: -r.amountCents, party: r.supplier, ref: "" })),
      ...data.asset.filter((r) => !r.paidOn).map((r) => ({ type: "asset", id: r.id, date: r.date, cents: -r.costCents, party: r.supplier || r.name, ref: "" })),
    ].filter((i) => i.cents !== 0);
    return { bank: true, suggestions: suggest({ open, lines, used: new Set(Object.values(data.links)) }).slice(0, 200) };
  });

  post("/api/export", "One year as CSV text (semicolons, decimal comma).", { year: sc.int({}), kind: sc.string({ max: 12 }) }, async (profile, b) => {
    const year = yearOf(b.year), data = await store.read(profile), all = await rows(profile);
    const overview = b.kind === "overview" ? yearOverview({ year, data, invoices: all, inputs: cleanYear(year, data.years[year]), today: today() }) : null;
    return { csv: toCsv(b.kind, { year, data, invoices: all, overview }) };
  });

  const api = async (req, res, url) => {
    if (await table.dispatch(req, res, url.pathname, { send: (_q, r, st, b) => send(r, st, b), url })) return true;
    send(res, 404, { error: "not found" });
    return true;
  };
  return { table, api };
}
