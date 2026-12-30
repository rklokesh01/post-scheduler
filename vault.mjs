/* The Vault: a folder of designs on your computer. The app reads it, never changes it, and remembers which designs it has used. */
import * as G from "./github.mjs?v=1798660438";
import { addDays, openSlots, parts } from "./plan.mjs?v=1798660438";
const PIC = /\.(png|jpe?g|webp)$/i, hidden = (n) => n.startsWith(".") || n.startsWith("_"), natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });
export const LEDGER = "state/vault.json", HORIZON = 60, canPick = "showDirectoryPicker" in window;
const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].slice(0, 10).map((v) => v.toString(16).padStart(2, "0")).join("");
export const saved = () => G.keep("vault-folder"), forget = () => G.keep("vault-folder", null);
export async function pick() { const d = await window.showDirectoryPicker({ id: "vault", mode: "read" }); await G.keep("vault-folder", d); return d; }
export const allowed = async (d) => (await d.queryPermission({ mode: "read" })) === "granted", ask = async (d) => (await d.requestPermission({ mode: "read" })) === "granted";

/** Each image is a design. A folder of images inside the Vault is one carousel. Folders of folders are looked through. */
export async function read(dir) {
  const out = [], walk = async (d, path, top) => {
    const pics = [], dirs = []; for await (const [name, e] of d.entries()) { if (hidden(name)) continue; if (e.kind === "directory") dirs.push(e); else if (PIC.test(name)) pics.push({ name, path: `${path}${name}`, get: () => e.getFile() }); }
    pics.sort((a, b) => natural(a.name, b.name)); if (!top && !dirs.length && pics.length > 1) out.push({ name: d.name, files: pics.slice(0, 20), extra: Math.max(0, pics.length - 20) }); else out.push(...pics.map((p) => ({ name: p.name.replace(/\.\w+$/, ""), files: [p] })));
    for (const x of dirs.sort((a, b) => natural(a.name, b.name))) await walk(x, `${path}${x.name}/`, false);
  };
  await walk(dir, "", true); return out;
}
/** The same thing from a plain folder upload, for browsers that cannot keep a folder open. */
export function fromFiles(files) {
  const by = new Map(), L = [...files].filter((f) => PIC.test(f.name) && !f.webkitRelativePath.split("/").some(hidden)); for (const f of L) { const d = f.webkitRelativePath.split("/").slice(0, -1).join("/"); by.set(d, [...(by.get(d) ?? []), f]); }
  const all = [...by.keys()], out = []; for (const [d, fs] of [...by].sort((a, b) => natural(a[0], b[0]))) { fs.sort((a, b) => natural(a.name, b.name)); const pics = fs.map((f) => ({ name: f.name, path: f.webkitRelativePath, get: async () => f })); if (d.includes("/") && fs.length > 1 && !all.some((x) => x.startsWith(d + "/"))) out.push({ name: d.split("/").pop(), files: pics.slice(0, 20), extra: Math.max(0, pics.length - 20) }); else out.push(...pics.map((p) => ({ name: p.name.replace(/\.\w+$/, ""), files: [p] }))); }
  return out;
}
/** A design is known by its picture, not its file name, so renaming or moving it never posts it twice. Prints are remembered, so only new files are read. */
export async function mark(designs, say = () => {}) {
  let n = 0; const bad = []; await G.many(designs, async (d) => {
    try { const f = await d.files[0].get(), k = `print:${d.files[0].path}|${f.size}|${f.lastModified}`; let p = await G.keep(k); if (!p) { p = await hex(await f.arrayBuffer()); await G.keep(k, p); } d.key = (d.files.length > 1 ? "c" : "s") + p; } catch { bad.push(d.name); }
    if (++n % 20 === 0) say(`Looking at ${n} of ${designs.length}`);
  }, 4);
  const seen = new Set(), list = []; let copies = 0; for (const d of designs) { if (!d.key) continue; if (seen.has(d.key)) copies++; else { seen.add(d.key); list.push(d); } } return { list, copies, bad };
}
/** Where every design stands. The posts themselves are the truth, so this is right even after you delete or move one. */
export function count(ledger, list, tree) {
  const out = new Set(), wait = new Set(); for (const p of tree.keys()) { const id = p.split("/").pop().replace(".json", ""); if (p.startsWith("posted/")) out.add(id); else if (/^(queue|drafts)\//.test(p)) wait.add(id); }
  const c = { posted: 0, scheduled: 0, aside: [] }; for (const [k, v] of Object.entries(ledger)) if (out.has(v.post)) c.posted++; else if (wait.has(v.post)) c.scheduled++; else c.aside.push(k);
  return { ...c, fresh: list ? list.filter((d) => !ledger[d.key]) : null };
}
/** Open times in the next 60 days. */
export function room(taken, s) { const end = addDays(parts(Date.now(), s.tz).date, HORIZON); return openSlots(HORIZON * Math.max(1, s.times.length), taken, s).filter((t) => parts(t, s.tz).date < end); }
