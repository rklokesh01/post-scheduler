/* The Vault: a folder of designs on your computer. The app remembers which designs it has used and, if you want, moves those into a folder named Used. It never deletes a design. */
import * as G from "./github.mjs?v=1798661267";
import { addDays, openSlots, parts } from "./plan.mjs?v=1798661267";
const PIC = /\.(png|jpe?g|webp)$/i, hidden = (n) => n.startsWith(".") || n.startsWith("_"), natural = (a, b) => a.localeCompare(b, undefined, { numeric: true });
export const USED = "Used";
export const LEDGER = "state/vault.json", HORIZON = 60, canPick = "showDirectoryPicker" in window;
const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].slice(0, 10).map((v) => v.toString(16).padStart(2, "0")).join("");
export const saved = () => G.keep("vault-folder"), forget = () => G.keep("vault-folder", null);
export async function pick() { const d = await window.showDirectoryPicker({ id: "vault", mode: "read" }); await G.keep("vault-folder", d); return d; }
export const canMove = async (d) => (await d.queryPermission({ mode: "readwrite" })) === "granted", askMove = async (d) => (await d.requestPermission({ mode: "readwrite" })) === "granted";
export const allowed = async (d) => (await d.queryPermission({ mode: "read" })) === "granted", ask = async (d) => (await d.requestPermission({ mode: "read" })) === "granted";

/** Each image is a design. A folder of images inside the Vault is one carousel. Folders of folders are looked through. */
export async function read(dir) {
  const out = [], walk = async (d, path, top, used) => {
    const pics = [], dirs = []; for await (const [name, e] of d.entries()) { if (hidden(name)) continue; if (e.kind === "directory") dirs.push(e); else if (PIC.test(name)) pics.push({ name, path: `${path}${name}`, get: () => e.getFile() }); }
    const more = { parent: d, used };
    pics.sort((a, b) => natural(a.name, b.name)); if (!top && !dirs.length && pics.length > 1) out.push({ name: d.name, files: pics.slice(0, 20), extra: Math.max(0, pics.length - 20), used, set: d }); else out.push(...pics.map((p) => ({ name: p.name.replace(/\.\w+$/, ""), files: [p], ...more })));
    for (const x of dirs.sort((a, b) => natural(a.name, b.name))) { const n = out.length; await walk(x, `${path}${x.name}/`, top && x.name === USED, used || (top && x.name === USED)); for (const o of out.slice(n)) if (o.set === x) o.parent = d; }
  };
  await walk(dir, "", true, false); return out;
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
  const seen = new Set(), list = []; let copies = 0; for (const d of designs) { if (!d.key) continue; if (seen.has(d.key)) copies++; else { seen.add(d.key); list.push(d); } } return { list, copies, bad, all: designs.filter((d) => d.key) };
}
const there = async (d, name) => { for (const get of ["getFileHandle", "getDirectoryHandle"]) try { await d[get](name); return true; } catch (e) { if (e.name === "TypeMismatchError") return true; if (e.name !== "NotFoundError") throw e; } return false; };
const free = async (d, name) => { const [, base, ext] = name.match(/^(.*?)(\.\w+)?$/); for (let i = 1; ; i++) { const n = i === 1 ? name : `${base} (${i})${ext ?? ""}`; if (!(await there(d, n))) return n; } };
async function copy(from, to, name) { const f = await from.getFile(), h = await to.getFileHandle(name, { create: true }), w = await h.createWritable(); await w.write(f); await w.close(); const g = await h.getFile(); if (g.size !== f.size || (await hex(await g.arrayBuffer())) !== (await hex(await f.arrayBuffer()))) throw new Error(`${name} did not copy cleanly`); }
async function copyAll(from, to) { for await (const [name, e] of from.entries()) if (e.kind === "file") await copy(e, to, name); else await copyAll(e, await to.getDirectoryHandle(name, { create: true })); }
/** Puts used designs in Used, and designs that are free again back in the Vault. Each one is copied and compared first, and only then taken from the old place. */
export async function tidy(dir, list, ledger, say = () => {}) {
  const wrong = list.filter((d) => !!ledger[d.key] !== !!d.used); let n = 0; const left = []; if (!wrong.length) return { n, left }; const used = await dir.getDirectoryHandle(USED, { create: true });
  for (const d of wrong) try { const to = ledger[d.key] ? used : dir, from = d.set ?? null, old = from ? from.name : d.files[0].name, name = await free(to, old); if (from) { const t = await to.getDirectoryHandle(name, { create: true }); await copyAll(from, t); await d.parent.removeEntry(old, { recursive: true }); } else { await copy(await d.parent.getFileHandle(old), to, name); await d.parent.removeEntry(old); } if (++n % 10 === 0) say(`Moving used designs, ${n} of ${wrong.length}`); } catch { left.push(d.name); }
  return { n, left };
}
/** Where every design stands. The posts themselves are the truth, so this is right even after you delete or move one. */
export function count(ledger, list, tree) {
  const out = new Set(), wait = new Set(); for (const p of tree.keys()) { const id = p.split("/").pop().replace(".json", ""); if (p.startsWith("posted/")) out.add(id); else if (/^(queue|drafts)\//.test(p)) wait.add(id); }
  const c = { posted: 0, scheduled: 0, aside: [] }; for (const [k, v] of Object.entries(ledger)) if (out.has(v.post)) c.posted++; else if (wait.has(v.post)) c.scheduled++; else c.aside.push(k);
  return { ...c, fresh: list ? list.filter((d) => !ledger[d.key]) : null };
}
/** Spreads carousels evenly between single designs. */
export function spread(list) { const at = (L) => L.map((d, i) => [(i + 0.5) / L.length, d]), many = (d) => d.files.length > 1; return [...at(list.filter((d) => !many(d))), ...at(list.filter(many))].sort((a, b) => a[0] - b[0]).map((x) => x[1]); }
/** Open times in the next 60 days. */
export function room(taken, s) { const end = addDays(parts(Date.now(), s.tz).date, HORIZON); return openSlots(HORIZON * Math.max(1, s.times.length), taken, s).filter((t) => parts(t, s.tz).date < end); }
