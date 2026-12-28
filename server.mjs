// Bookkeeping for a one-person business with the small business scheme (KOR): local server, Node built-ins only.
// Its own data is the purchases, assets, kilometres, hours and other income, in the userdata folder (PersonalSuite/bookkeeping).
// Invoices stay in the Invoices app (read here, marked paid there); bank lines stay in the Finance app (read-only here).
// Served by the Personal suite only: http://localhost:8780/bookkeeping/
import { resolve, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { shield } from "../../shared/node/guard.mjs";
import { suitePort } from "../../shared/node/suites.mjs";
import { userDataDir, suiteRoot, startMirror, storageRoutes } from "../../shared/node/userdir.mjs";
import { send, readJson, serveFile, guard, isSharedAsset } from "../../shared/node/http.mjs";
import { serveAppFile } from "../../shared/node/asset-links.mjs";
import { createStore as createBankStore } from "../finance/lib/db.mjs";
import { invoiceProfiles, readInvoices, setInvoicePaid } from "../invoices/server.mjs";
import { createStore } from "./lib/store.mjs";
import { createRoutes } from "./lib/routes.mjs";

const ROOT = resolve(fileURLToPath(new URL(".", import.meta.url)));
const SHARED = resolve(ROOT, "..", "..", "shared");
const DATA = userDataDir({ suite: "PersonalSuite", app: "bookkeeping" });
const STORE = { suite: "PersonalSuite", app: "bookkeeping", dir: DATA }; startMirror(STORE);
const PORT = Number(process.env.SUITE_PORT || process.env.PORT) || suitePort("personal");   // the Personal suite's port (one port per suite)
const HEADER = "x-bookkeeping-app";

export const store = createStore(DATA);
const bank = createBankStore(join(suiteRoot("PersonalSuite"), "finance"));
export const { table: apiRoutes, api } = createRoutes({ send, store, invoices: { profiles: invoiceProfiles, read: readInvoices, setPaid: setInvoicePaid }, bankFile: bank.fileOf,
  lettersDir: process.env.FINANCE_LETTERS_DIR || join(suiteRoot("PersonalSuite"), "..", "berichtenbox") });

export const handler = async (req, res) => {
  if (shield(req, res)) return;
  try {
    const blocked = guard(req, { port: PORT, header: HEADER });
    if (blocked) return send(res, 403, { error: blocked });
    const url = new URL(req.url, "http://x");
    if (url.pathname.startsWith("/api/storage") && await storageRoutes(req, res, url.pathname, STORE, { send: (r, st, b) => send(r, st, b), readJson })) return;
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    if (url.pathname.startsWith("/shared/")) {
      const rel = decodeURIComponent(url.pathname.slice("/shared/".length));
      if (!isSharedAsset(rel)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
      return await serveFile(res, SHARED, rel);
    }
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (!rel || rel.endsWith("/")) rel += "index.html";
    if (!/^(index\.html|js\/[\w.-]+\.mjs)$/.test(rel)) return send(res, 403, "Forbidden", "text/plain; charset=utf-8");
    return await serveAppFile(req, res, ROOT, rel, SHARED);
  } catch (e) {
    if (e.code === "ENOENT") return send(res, 404, "Not found", "text/plain; charset=utf-8");
    return send(res, e.status || 500, { error: e.status ? e.message : "Something went wrong" });
  }
};
// run on its own, or mounted by the personal suite server (one port for every personal app)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log("Bookkeeping runs inside the Personal suite: start personal/tray/Start Personal.cmd, then open http://localhost:8780/bookkeeping/");
  process.exit(1);
}
