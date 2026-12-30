/* A pretend GitHub that lives in memory, so the app can be tried without connecting anything. Nothing is saved or posted. */
const blobs = new Map(), trees = new Map(), commits = new Map(); let head, n = 0; const id = () => "demo" + ++n, put = (b) => { const s = id(); blobs.set(s, b); return s; }, json = (o) => put(new Blob([JSON.stringify(o)]));
const iso = (t) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z"), css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v);
async function art(i) { const c = document.createElement("canvas"); c.width = 800; c.height = 600; const x = c.getContext("2d"); x.fillStyle = `oklch(${i % 2 ? 24 : 88}% 0.05 ${i * 67})`; x.fillRect(0, 0, 800, 600); x.fillStyle = `oklch(${i % 2 ? 90 : 30}% 0.06 ${i * 67})`; x.font = `500 64px ${css("--font-display")}`; x.fillText("Sample " + (i + 1), 72, 320); x.fillRect(72, 360, 220 + i * 40, 12); return new Promise((ok) => c.toBlob(ok, "image/jpeg", 0.8)); }
let made; async function start() {
  const f = {}, words = ["A pricing page people can decide from in ten seconds.", "Your empty state is a first impression. Treat it like one.", "One screen, one job. Everything else moved a click away.", "Trust starts before the first invoice.", "Your demo needs three screens, not fifteen.", "The headline should sound like your happiest customer."];
  for (let i = 0; i < 6; i++) f[`media/demo/${i}.jpg`] = put(await art(i));
  const day = Math.floor(Date.now() / 864e5) * 864e5, slots = []; for (let d = 0; slots.length < 18; d++) for (const h of [13.5, 16.5, 19.5, 23.5]) if (day + d * 864e5 + h * 36e5 > Date.now() + 6e5) slots.push(day + d * 864e5 + h * 36e5);
  slots.slice(0, 18).forEach((at, i) => { const p = { id: "sample-" + String(i).padStart(2, "0"), text: words[i % 6] + (i >= 6 ? `\n\nPart ${Math.floor(i / 6) + 1} of the series.` : ""), networks: ["linkedin", "x", "facebook"], media_type: "image", media: [{ path: `media/demo/${i % 6}.jpg` }], scheduled_at: iso(at), status: "pending" }; if (i === 0) p.targets = { x: { status: "handed" }, facebook: { status: "handed" } }; f[`queue/${p.id}.json`] = json(p); });
  f["posted/demo/sample-done.json"] = json({ id: "sample-done", text: "The first sample post, already out.", networks: ["linkedin", "x", "facebook"], posted_at: iso(Date.now() - 864e5), targets: { linkedin: { status: "posted", plug: "posted" }, x: { status: "posted" }, facebook: { status: "posted" } } });
  f["state/health.json"] = json({ checked_at: iso(Date.now()), networks: { linkedin: { ok: true, name: "Sample", via: "linkedin", days_left: 52 }, x: { ok: true, name: "Sample", via: "buffer" }, facebook: { ok: true, name: "Sample Page", via: "buffer" } } });
  const t = id(); trees.set(t, f); head = id(); commits.set(head, t);
}
export async function demo(path, { body } = {}) {
  await (made ??= start()); const p = path.split("?")[0], last = p.split("/").pop();
  if (p.startsWith("/git/ref/")) return { object: { sha: head } }; if (p.startsWith("/git/commits/")) return { tree: { sha: commits.get(last) } }; if (p === "/git/commits") { const c = id(); commits.set(c, body.tree); return { sha: c }; }
  if (p.startsWith("/git/trees/")) return { tree: Object.entries(trees.get(commits.get(head))).map(([path, sha]) => ({ path, sha, type: "blob" })) };
  if (p === "/git/trees") { const f = { ...trees.get(body.base_tree) }; for (const x of body.tree) if (x.content != null) f[x.path] = put(new Blob([x.content])); else if (x.sha === null) delete f[x.path]; else f[x.path] = x.sha; const t = id(); trees.set(t, f); return { sha: t }; }
  if (p.startsWith("/git/refs/")) { head = body.sha; return {}; } if (p === "/git/blobs") return { sha: put(new Blob([Uint8Array.from(atob(body.content), (c) => c.charCodeAt(0))])) }; if (p.startsWith("/git/blobs/")) return blobs.get(last);
  if (p.includes("/runs")) return { workflow_runs: [{ created_at: iso(Date.now() - 6e5), conclusion: "success", status: "completed", html_url: "https://github.com" }] }; return null;
}
