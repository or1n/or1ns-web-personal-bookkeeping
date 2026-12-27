// One profile = <data>/profiles/<name>/ (main = <data>/): bookkeeping.json, one copy per day in backups/, receipts/ by content hash.
import { mkdir, copyFile, stat, readdir, unlink, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { keepCorrupt } from "../../../shared/node/files.mjs";
import { upgrade, writeVersioned } from "../../../shared/node/versioned-json.mjs";
import { fail, TYPES } from "./model.mjs";

export const MAX_RECORDS = 20000;
export const MAX_RECEIPT = 8 * 1024 * 1024;
const KEEP_BACKUPS = 60;
const KINDS = [
  { ext: "pdf", type: "application/pdf", ok: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-" },
  { ext: "png", type: "image/png", ok: (b) => b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a" },
  { ext: "jpg", type: "image/jpeg", ok: (b) => b.subarray(0, 3).toString("hex") === "ffd8ff" },
  { ext: "webp", type: "image/webp", ok: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP" },
];

export const emptyData = () => ({ ...Object.fromEntries(TYPES.map((t) => [t, []])), years: {}, links: {}, tax: {} });

export function createStore(dir) {
  const folderOf = (profile) => (profile === "main" ? dir : join(dir, "profiles", profile));
  const fileOf = (profile) => join(folderOf(profile), "bookkeeping.json");

  async function read(profile) {
    const file = fileOf(profile);
    let f = null;
    if (existsSync(file)) {
      // a damaged file is never written over
      try { f = upgrade(JSON.parse(await readFile(file, "utf8")), 1).data; }
      catch { keepCorrupt(file); throw fail("The bookkeeping file is damaged; restore it from the backups folder", 500); }
    }
    const out = emptyData();
    for (const t of TYPES) if (Array.isArray(f?.[t])) out[t] = f[t];
    if (f?.years && typeof f.years === "object") out.years = f.years;
    if (f?.links && typeof f.links === "object") out.links = f.links;
    if (f?.tax && typeof f.tax === "object") out.tax = f.tax;
    return out;
  }

  let queue = Promise.resolve();
  /** Read, change and save as one step; changes wait for each other. */
  function change(profile, fn) {
    const run = async () => {
      const data = await read(profile), file = fileOf(profile), backups = join(folderOf(profile), "backups");
      const result = await fn(data);
      await mkdir(backups, { recursive: true });
      const copy = join(backups, `bookkeeping-${new Date().toISOString().slice(0, 10)}.json`);
      if (existsSync(file) && !(await stat(copy).catch(() => null))) {
        await copyFile(file, copy);
        const days = (await readdir(backups)).filter((n) => /^bookkeeping-\d{4}-\d\d-\d\d\.json$/.test(n)).sort();
        for (const name of days.slice(0, Math.max(0, days.length - KEEP_BACKUPS))) await unlink(join(backups, name)).catch(() => {});
      }
      await writeVersioned(file, data, 1);
      return result;
    };
    const next = queue.then(run, run);
    queue = next.catch(() => {});
    return next;
  }

  /** Stores an attachment; the type comes from the bytes, never from the name. */
  async function putReceipt(profile, base64, name) {
    const bytes = Buffer.from(String(base64), "base64");
    if (!bytes.length || bytes.length > MAX_RECEIPT) throw fail("A receipt is at most 8 MB", 413);
    const kind = KINDS.find((k) => k.ok(bytes));
    if (!kind) throw fail("A receipt is a PDF, PNG, JPEG or WebP file");
    const file = `${createHash("sha256").update(bytes).digest("hex")}.${kind.ext}`;
    const folder = join(folderOf(profile), "receipts");
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, file), bytes);
    const clean = String(name || "receipt").replace(/[^\p{L}\p{N} ._-]+/gu, "_").slice(0, 100);
    return { file, name: clean, type: kind.type, size: bytes.length };
  }
  async function getReceipt(profile, receipt) {
    if (!/^[0-9a-f]{64}\.(pdf|png|jpg|webp)$/.test(receipt?.file || "")) throw fail("No receipt", 404);
    return (await readFile(join(folderOf(profile), "receipts", receipt.file))).toString("base64");
  }

  return {
    fileOf, read, change, putReceipt, getReceipt,
    exists: (profile) => existsSync(fileOf(profile)),
    async profiles() {
      const dirs = await readdir(join(dir, "profiles"), { withFileTypes: true }).catch(() => []);
      return dirs.filter((d) => d.isDirectory() && /^[a-z0-9][a-z0-9-]{0,30}$/.test(d.name)).map((d) => d.name);
    },
    create: (profile) => change(profile, () => {}),
  };
}
