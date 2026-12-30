/* Reads and writes your private repo. Files are remembered by their fingerprint, so a refresh with 240 posts costs one request, not 240. */
import { demo } from "./demo.mjs?v=1798662727";
export const cfg = JSON.parse(localStorage.getItem("sch2-cfg") || "null") ?? { owner: "rklokesh01", repo: "scheduler-data", branch: "main", token: "" };
export const WORKFLOW = "scheduler.yml";
export function saveCfg(c) { Object.assign(cfg, c); if (!cfg.demo) localStorage.setItem("sch2-cfg", JSON.stringify(cfg)); }
const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
export async function gh(path, { method = "GET", body, raw, tries = 5 } = {}) {
  if (cfg.demo) return demo(path, { method, body });
  for (let i = 1; ; i++) {
    const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`, { method, cache: "no-store", headers: { Authorization: `Bearer ${cfg.token}`, Accept: raw ? "application/vnd.github.raw" : "application/vnd.github+json", ...(body ? { "Content-Type": "application/json" } : {}) }, body: body && JSON.stringify(body) });
    if (r.ok) return raw ? r.blob() : r.status === 204 ? null : r.json().catch(() => null);
    const m = (await r.json().catch(() => ({}))).message ?? r.statusText;
    // GitHub slows down big uploads. Waiting and going on is the right answer.
    if ((r.status === 429 || (r.status === 403 && /rate limit|abuse/i.test(m)) || r.status >= 500) && i < tries) { await pause(Math.min((Number(r.headers.get("retry-after")) || 15 * i) * 1000, 90000)); continue; }
    throw Object.assign(new Error({ 401: "GitHub did not accept the token. Paste it again.", 404: `GitHub cannot find ${cfg.owner}/${cfg.repo} with this token.` }[r.status] ?? `GitHub: ${m}`), { status: r.status });
  }
}
const db = new Promise((ok) => { const q = indexedDB.open("scheduler", 1); q.onupgradeneeded = () => q.result.createObjectStore("blobs"); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); });
const store = async (mode, f) => { const d = await db; if (!d) return; return new Promise((ok) => { const q = f(d.transaction("blobs", mode).objectStore("blobs")); q.onsuccess = () => ok(q.result); q.onerror = () => ok(); }); };
/** Small things this browser remembers: the Vault folder and which files it has already looked at. */
const demoKeep = new Map();
export async function keep(key, value) { if (cfg.demo) return value === undefined ? demoKeep.get(key) : void demoKeep.set(key, value); return value === undefined ? store("readonly", (s) => s.get(key)) : store("readwrite", (s) => (value === null ? s.delete(key) : s.put(value, key))); }
const memory = new Map();
export async function blob(sha) {
  if (memory.has(sha)) return memory.get(sha);
  let b = cfg.demo ? null : await store("readonly", (s) => s.get(sha));
  if (!b) { b = await gh(`/git/blobs/${sha}`, { raw: true }); if (!cfg.demo) store("readwrite", (s) => s.put(b, sha)); }
  memory.set(sha, b); return b;
}
export async function many(items, fn, n = 8) { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } })); return out; }
export let tree = new Map();
export async function load() { const t = await gh(`/git/trees/${cfg.branch}?recursive=1&t=${Date.now()}`); tree = new Map(t.tree.filter((x) => x.type === "blob").map((x) => [x.path, x.sha])); return tree; }
const b64 = async (b) => { const u = new Uint8Array(await b.arrayBuffer()); let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
export async function upload(file) { const { sha } = await gh("/git/blobs", { method: "POST", body: { content: await b64(file), encoding: "base64" } }); memory.set(sha, file); if (!cfg.demo) store("readwrite", (s) => s.put(file, sha)); return sha; }

/** All changes land together or not at all. `make` gets the newest version each time, so nothing the engine just wrote is lost. */
export async function commit(message, make) {
  for (let i = 0; i < 6; i++) {
    const head = (await gh(`/git/ref/heads/${cfg.branch}?t=${Date.now()}`)).object.sha, base = (await gh(`/git/commits/${head}`)).tree.sha;
    await load(); const files = await make(tree); if (!files?.length) return;
    const list = files.filter((f) => !f.del || tree.has(f.path)).map((f) => ({ path: f.path, mode: "100644", type: "blob", ...(f.del ? { sha: null } : f.sha ? { sha: f.sha } : { content: f.text }) }));
    if (!list.length) return;
    const t = await gh("/git/trees", { method: "POST", body: { base_tree: base, tree: list } }), c = await gh("/git/commits", { method: "POST", body: { message, tree: t.sha, parents: [head] } });
    try { await gh(`/git/refs/heads/${cfg.branch}`, { method: "PATCH", body: { sha: c.sha, force: false } }); await load(); return; } catch (e) { if (e.status !== 422) throw e; await pause(700 * (i + 1)); }
  }
  throw new Error("GitHub was busy. Nothing was lost, try again.");
}
export const dispatch = (action, post_id = "") => gh(`/actions/workflows/${WORKFLOW}/dispatches`, { method: "POST", body: { ref: cfg.branch, inputs: { action, post_id } } });
export const lastRun = async () => (await gh(`/actions/workflows/${WORKFLOW}/runs?per_page=1`)).workflow_runs[0];
