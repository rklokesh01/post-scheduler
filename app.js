import * as G from "./github.mjs?v=1798652028";
import { numbered, prepare } from "./slides.mjs?v=1798652028";
import { LIMITS, MAX_IMAGES, NAMES, NETWORKS, filesOf, lengthFor, mediaFor, networksOf, plugText, problem, shortenForX, textFor } from "./text.mjs?v=1798652028";
import { addDays, ampm, mix, openSlots, parts, readAnswer, slotsOn, zoned } from "./plan.mjs?v=1798652028";
const $ = (q, e = document) => e.querySelector(q), $$ = (q, e = document) => [...e.querySelectorAll(q)], h = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const iso = (t = Date.now()) => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z"), newId = (n = 0) => { const p = (x) => String(x).padStart(2, "0"), d = new Date(); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${Math.random().toString(36).slice(2, 5).padEnd(3, "0")}${n ? n : ""}`; };
const DEFAULTS = { schedule: { days: [0, 1, 2, 3, 4, 5, 6], times: ["08:30", "11:30", "14:30", "18:30"], tz: "America/New_York" }, networks: [...NETWORKS], plug: { text: "", link: "", delay_hours: 2 } };
const ZONES = [["America/New_York", "New York"], ["America/Los_Angeles", "San Francisco"], ["Europe/London", "London"], ["Europe/Berlin", "Berlin"], ["Australia/Sydney", "Sydney"], ["Asia/Tokyo", "Tokyo and Seoul"], ["Asia/Kolkata", "India"]];
const VIEWS = [["plan", "Plan"], ["bulk", "Bulk add"], ["drafts", "Drafts"], ["posted", "Posted"], ["connections", "Connections"], ["settings", "Settings"]];
let posts = new Map(), settings = structuredClone(DEFAULTS), raw = {}, health = null, run = null, view = "plan", ed = null, days = 14, shown = 60, bulk = { designs: [], per: 4, busy: false };

let tt; const toast = (t, ms = 4200) => { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(tt); tt = setTimeout(() => e.classList.remove("on"), ms); ($("#panel").open ? $("#panel") : document.body).append(e); };
const when = (t) => new Date(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }), ago = (t) => { const m = Math.round((Date.now() - new Date(t)) / 6e4); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} days ago`; };
const inFolder = (f) => [...posts.values()].filter((p) => p._folder === f), queue = () => inFolder("queue").sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
const T = (p, n) => p.targets?.[n] ?? {}, started = (p) => Object.values(p.targets ?? {}).some((t) => ["sending", "handed", "posted"].includes(t.status)), attention = () => queue().filter((p) => networksOf(p).some((n) => ["failed", "check"].includes(T(p, n).status)));
const plain = (p) => Object.fromEntries(Object.entries(p).filter(([k]) => !k.startsWith("_"))), file = (folder, p) => ({ path: `${folder}/${p.id}.json`, text: JSON.stringify(plain(p), null, 2) + "\n" });

/* ---------- loading ---------- */
async function load() {
  const tree = await G.load(), read = async (sha) => JSON.parse(await (await G.blob(sha)).text());
  const files = [...tree].filter(([p]) => /^(drafts|queue)\/[^/]+\.json$/.test(p)), done = [...tree].filter(([p]) => /^posted\/.+\.json$/.test(p)).sort((a, b) => b[0].split("/").pop().localeCompare(a[0].split("/").pop())).slice(0, 300);
  const next = new Map();
  await G.many([...files, ...done], async ([path, sha]) => { try { const p = await read(sha); if (p?.id) next.set(p.id, { ...p, _folder: path.split("/")[0], _path: path }); } catch (e) { if (e.status) throw e; } });
  posts = next;
  if (tree.has("config/settings.json")) { raw = await read(tree.get("config/settings.json")); settings = { ...structuredClone(DEFAULTS), ...raw, schedule: { ...DEFAULTS.schedule, ...raw.schedule }, plug: { ...DEFAULTS.plug, ...raw.plug } }; }
  health = tree.has("state/health.json") ? await read(tree.get("state/health.json")) : null;
  const on = NETWORKS.filter((n) => health?.networks?.[n]?.ok); if (!raw.networks) settings.networks = on.length ? on : [...NETWORKS]; // until you choose, new posts go to whatever is connected
  run = await G.lastRun().catch(() => null);
}
async function refresh(quiet) { try { await load(); if (!quiet || !$("#panel").open) render(); nudge(); } catch (e) { if (!quiet) toast(e.message); if (e.status === 401) login(e.message); } }
/** If GitHub's timer is late and the app is open, the app starts the run itself. */
let nudged = 0; function nudge() { const late = queue().some((p) => new Date(p.scheduled_at) < Date.now() - 10 * 6e4 && networksOf(p).some((n) => !T(p, n).status && health?.networks?.[n]?.ok)); if (late && Date.now() - nudged > 20 * 6e4) { nudged = Date.now(); G.dispatch("publish").catch(() => {}); } }
const pics = new Map();
async function picture(path) { if (pics.has(path)) return pics.get(path); const sha = G.tree.get(path); if (!sha) return ""; const u = URL.createObjectURL(await G.blob(sha)); pics.set(path, u); return u; }
const thumb = (p, cls = "pic") => { const m = p.media?.[0]?.path; return m && /\.(jpe?g|png|gif|webp)$/i.test(m) ? `<img class="${cls}" data-pic="${h(m)}" alt="">` : `<span class="${cls}"></span>`; };
const slidesOf = (p) => (p.media?.length > 1 ? `${p.media.length} slides, ` : "");
const seer = new IntersectionObserver((es) => es.forEach(async (e) => { if (e.isIntersecting) { seer.unobserve(e.target); try { const u = await picture(e.target.dataset.pic); if (u) e.target.src = u; } catch {} } }), { rootMargin: "300px" });
const paint = () => $$("img[data-pic]:not([src])").forEach((i) => seer.observe(i));

/* ---------- screens ---------- */
function login(msg = "") {
  $("#app").innerHTML = `<form class="login" id="login"><h1>Scheduler</h1><p class="muted">Connect it to your private GitHub repo. The token stays in this browser.</p><div><label for="lo">Repository</label><input id="lo" name="repo" value="${h(G.cfg.owner + "/" + G.cfg.repo)}" required></div><div><label for="lt">GitHub token</label><input id="lt" name="token" type="password" placeholder="github_pat_…" autocomplete="off" required></div><div class="row"><button class="btn main">Connect</button><button class="btn" type="button" data-act="demo">Try it with sample posts</button></div><details class="small"><summary>How to get the token</summary><p class="muted">Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub's new token page</a>. Choose "Only select repositories" and pick scheduler-data. Under Repository permissions set Contents and Actions to Read and write. Generate it and paste it here.</p></details><p class="bad small" role="alert">${h(msg)}</p></form>`;
}
function render() {
  view = VIEWS.some(([v]) => v === location.hash.slice(1)) ? location.hash.slice(1) : "plan";
  const n = { plan: queue().length, drafts: inFolder("drafts").length, bulk: bulk.designs.length };
  $("#app").innerHTML = `<div class="shell"><aside class="side"><nav aria-label="Scheduler"><strong>Scheduler</strong>${VIEWS.map(([v, l]) => `<a href="#${v}"${v === view ? ' aria-current="page"' : ""}>${l}${n[v] ? `<span>${n[v]}</span>` : ""}</a>`).join("")}</nav></aside><main>${V[view]()}</main></div>`;
  paint(); if (view === "settings") mine(); if (view === "bulk") bindDrop($("#bdrop"), bulkAdd);
}
const head = (t, p, x = "") => `<header class="head"><div><h1>${t}</h1><p class="muted">${p}</p></div>${x}</header>`, NEW = `<div class="row"><a class="btn" href="#bulk">Bulk add</a><button class="btn main" data-act="new">New post</button></div>`;
const word = (p, n) => { const t = T(p, n); return { sending: ["wait", "sending"], handed: ["ok", "ready to go out"], posted: ["ok", "posted"], failed: ["bad", "failed"], check: ["bad", "check it"], skipped: ["muted", "skipped"] }[t.status] ?? (t.error ? ["wait", "will retry"] : ["muted", "waiting"]); };
function strip() {
  const H = health?.networks ?? {}, late = run && Date.now() - new Date(run.created_at) > 3 * 36e5;
  return `${G.cfg.demo ? `<p class="note">You are looking at sample posts. Nothing here is saved or posted. <a href="./">Connect your account</a></p>` : ""}<div class="status">${NETWORKS.map((n) => `<span class="${H[n]?.ok ? "ok" : "bad"}">${NAMES[n]} ${H[n]?.ok ? "connected" : H[n]?.error ? "needs attention" : "not connected"}</span>`).join("")}<span class="${late || run?.conclusion === "failure" ? "bad" : "muted"}">${run ? `Last run ${ago(run.created_at)}${run.conclusion === "failure" ? ", it failed" : ""}` : "The engine has not run yet"}</span></div>`;
}
/** One posting time, with the same moment in your own time zone next to it. */
const timeRow = (t) => { const [H, M] = t.split(":").map(Number), opt = (v, l, on) => `<option value="${v}"${on ? " selected" : ""}>${l}</option>`; return `<div class="row time"><select data-h aria-label="Hour">${Array.from({ length: 12 }, (_, i) => opt(i + 1, i + 1, (H % 12 || 12) === i + 1)).join("")}</select><select data-m aria-label="Minutes">${[...new Set([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, M])].sort((a, b) => a - b).map((m) => opt(String(m).padStart(2, "0"), String(m).padStart(2, "0"), m === M)).join("")}</select><select data-p aria-label="AM or PM">${opt("AM", "AM", H < 12)}${opt("PM", "PM", H >= 12)}</select><span class="small muted" data-mine></span><button type="button" class="btn text" data-act="dropTime">Remove</button></div>`; };
const readTimes = () => $$("#times .time").map((r) => { const h = (+$("[data-h]", r).value % 12) + ($("[data-p]", r).value === "PM" ? 12 : 0); return `${String(h).padStart(2, "0")}:${$("[data-m]", r).value}`; });
function mine() { const tz = $("#sz")?.value, own = Intl.DateTimeFormat().resolvedOptions().timeZone; if (!tz) return; const list = readTimes(); $$("#times [data-mine]").forEach((e, i) => { const t = zoned(parts(Date.now(), tz).date, list[i], tz); e.textContent = own === tz ? "" : `${new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })} for you`; }); }
const V = {
  plan() {
    const q = queue(), A = attention(), s = settings.schedule, today = parts(Date.now(), s.tz).date, by = {}, last = q.at(-1);
    for (const p of q) (by[parts(new Date(p.scheduled_at), s.tz).date] ??= []).push(p);
    let out = ""; for (let i = 0; i < days; i++) {
      const d = addDays(today, i), L = by[d] ?? [], open = slotsOn(d, s).filter((x) => x.at > Date.now() && !L.some((p) => Math.abs(new Date(p.scheduled_at) - x.at) < 20 * 6e4));
      const cells = [...L.map((p) => ({ at: +new Date(p.scheduled_at), p })), ...open].sort((a, b) => a.at - b.at); if (!cells.length) continue;
      out += `<div class="day"><div><b>${i === 0 ? "Today" : i === 1 ? "Tomorrow" : new Date(d + "T12:00Z").toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}</b><span class="small muted">${new Date(d + "T12:00Z").toLocaleDateString(undefined, { day: "numeric", month: "short", timeZone: "UTC" })}</span></div><div class="slots">${cells.map((c) => { const time = ampm(parts(c.at, s.tz).time); if (!c.p) return `<button class="slot empty" data-act="new" data-at="${c.at}">${time}, add a post</button>`; const N = networksOf(c.p), w = N.map((n) => word(c.p, n)), b = w.find((x) => x[0] === "bad") ?? w.find((x) => x[0] === "wait"); return `<button class="slot" data-open="${h(c.p.id)}" draggable="${!started(c.p)}">${thumb(c.p)}<span><span class="t">${h(c.p.text || "No text")}</span><span class="${b ? b[0] : "muted"}">${time}, ${b ? "" : slidesOf(c.p)}${b ? b[1] : N.length === NETWORKS.length ? "all four" : N.map((n) => NAMES[n]).join(", ")}</span></span></button>`; }).join("")}</div></div>`;
    }
    return head("Plan", last ? `${q.length} posts scheduled, the last on ${new Date(last.scheduled_at).toLocaleDateString(undefined, { day: "numeric", month: "long" })}. Times are ${ZONES.find((z) => z[0] === s.tz)?.[1] ?? s.tz}.` : "Nothing is scheduled. Add one post, or 60 days at once.", NEW) + strip()
      + (A.length ? `<section class="note"><h2>${A.length} post${A.length > 1 ? "s need" : " needs"} you</h2><div class="list">${A.map((p) => `<div class="item">${thumb(p)}<div><p class="clip">${h(p.text)}</p>${networksOf(p).filter((n) => ["failed", "check"].includes(T(p, n).status)).map((n) => `<p class="small bad">${NAMES[n]}: ${h(T(p, n).error)}</p>`).join("")}</div><button class="btn" data-open="${h(p.id)}">Open</button></div>`).join("")}</div></section>` : "")
      + out + `<div class="row block"><button class="btn" data-act="more">Show more days</button></div>`;
  },
  bulk() {
    const D = bulk.designs, order = mix(D), blank = D.filter((d) => !d.posts.length).length, at = openSlots(order.length, queue().map((p) => new Date(p.scheduled_at)), settings.schedule), s = settings.schedule, full = 60 * s.times.length;
    const long = order.filter((o) => !o.x && lengthFor("x", o.text) > 280).length;
    return head("Bulk add", `${s.times.length} posts a day for 60 days is ${full} posts. Use your designs more than once: ${Math.ceil(full / 4)} designs with 4 different captions each fills it.`)
      + `<section class="step"><b>1</b><div><h2>Add your designs</h2><p class="muted">Large files are made smaller for you. The file name helps Claude write the caption, so name it for what it shows.</p><label class="drop" id="bdrop"><b>Drop images here, or choose files</b><span class="muted small">For a carousel, drop a folder of slides, or name them Pricing 1, Pricing 2, Pricing 3</span><input type="file" accept="image/png,image/jpeg,image/webp" multiple></label>${D.length ? `${numbered(D).length ? `<div class="note row"><p>${numbered(D).length} set${numbered(D).length > 1 ? "s" : ""} of numbered files, like ${h(numbered(D)[0].map((x) => x.d.name).slice(0, 2).join(" and "))}.</p><button class="btn" data-act="group">Make them carousels</button></div>` : ""}<div class="pics">${D.map((d) => `<div class="tile wide" draggable="true" data-design="${d.id}"><img class="pic" src="${d.slides[0].url}" alt=""><span class="small name">${h(d.name)}</span>${d.slides.length > 1 ? `<span class="small muted">${d.slides.length} slides</span>` : ""}<span>${d.slides.length > 1 ? `<button class="small" data-act="split" data-id="${d.id}">Split</button> ` : ""}<button class="small" data-act="undesign" data-id="${d.id}" aria-label="Remove ${h(d.name)}">Remove</button></span></div>`).join("")}</div><p class="small muted">${D.length} design${D.length > 1 ? "s" : ""}${D.some((d) => d.slides.length > 1) ? `, ${D.filter((d) => d.slides.length > 1).length} of them carousels` : ""}. Drag one onto another to put them in the same carousel.</p>` : ""}</div></section>`
      + (D.length ? `<section class="step"><b>2</b><div><h2>Captions</h2><p class="muted">Copy the brief, attach the images it names in a Claude chat, and paste the answer back. It uses your Claude plan, not a paid key.</p><div class="row"><label for="per" class="small">Captions per design</label><select id="per" data-per>${[1, 2, 3, 4].map((n) => `<option${n === bulk.per ? " selected" : ""}>${n}</option>`).join("")}</select></div><div class="row"><button class="btn${blank ? " main" : ""}" data-act="brief">${blank ? `Copy brief for the next ${nextBatch().length}` : "All captions are in"}</button></div><div class="block"><label for="answer">Claude's answer</label><textarea id="answer"></textarea><div class="row"><button class="btn" data-act="answer">Use these captions</button></div></div><p class="small muted">${order.length} captions for ${D.length - blank} of ${D.length} designs.</p></div></section>` : "")
      + (order.length ? `<section class="step"><b>3</b><div><h2>Schedule ${order.length} posts</h2><p class="muted">${at.length ? `${s.times.length} a day in your open slots, from ${when(at[0])} to ${when(at.at(-1))} your time.` : "Set your posting times in Settings first."} The same design comes back only after every other design has been posted.</p>${long ? `<p class="wait small">${long} captions are too long for X. They are shortened at the end of a sentence for X only.</p>` : ""}<fieldset class="row">${NETWORKS.map((n) => `<label class="check"><input type="checkbox" name="bnet" value="${n}"${settings.networks.includes(n) ? " checked" : ""}>${NAMES[n]}</label>`).join("")}</fieldset><div class="row"><button class="btn main" data-act="bulkGo"${bulk.busy ? " disabled" : ""}>Schedule ${order.length} posts</button><span id="bp" class="small muted" aria-live="polite"></span></div></div></section>` : "");
  },
  drafts() { const D = inFolder("drafts").sort((a, b) => b.id.localeCompare(a.id)); return head("Drafts", D.length ? `${D.length} waiting for a date` : "No drafts", NEW) + `<div class="list">${D.map((p) => `<div class="item">${thumb(p)}<p class="clip">${h(p.text || "No text yet")}</p><button class="btn" data-open="${h(p.id)}">Edit</button></div>`).join("")}</div>`; },
  posted() {
    const P = inFolder("posted").sort((a, b) => (b.posted_at ?? "").localeCompare(a.posted_at ?? ""));
    return head("Posted", P.length ? "Newest first" : "Posts appear here once every network confirms them.") + `<div class="list">${P.slice(0, shown).map((p) => { const N = networksOf(p); return `<div class="item plain"><div><p class="clip">${h(p.text)}</p><p class="small muted">${p.posted_at ? when(p.posted_at) : ""} ${N.map((n) => { const u = T(p, n).url ?? (n === "linkedin" ? p.url : ""), pl = T(p, n).plug; return `${/^https:/.test(u ?? "") ? `<a href="${h(u)}" target="_blank" rel="noopener">${NAMES[n]}</a>` : NAMES[n]}${T(p, n).status === "skipped" ? " skipped" : ""}${pl === "posted" ? " with comment" : pl === "failed" ? ` <span class="bad">comment failed</span>` : ""}`; }).join(", ")}</p></div><div class="row">${N.some((n) => ["manual", "failed", "waiting"].includes(T(p, n).plug)) ? `<button class="btn" data-act="plug" data-id="${h(p.id)}">Add comment now</button>` : ""}</div></div>`; }).join("")}</div>${P.length > shown ? `<div class="row block"><button class="btn" data-act="older">Show older</button></div>` : ""}`;
  },
  connections() {
    const H = health?.networks ?? {}, how = { linkedin: "Straight to LinkedIn, comment included.", buffer: "Through Buffer's free plan. Buffer's clock posts it on time.", facebook: "Straight to your Page. Facebook's clock posts it on time." }, need = { linkedin: "Connect LinkedIn in Buffer. The same key covers it.", x: "Connect X in Buffer, then add the BUFFER_API_KEY and MEDIA_TOKEN secrets.", instagram: "Connect Instagram in Buffer, as a Creator or Business account. The same key covers it.", facebook: "Free Buffer has 3 channels, so your Page connects directly. Add FB_PAGE_TOKEN and FB_PAGE_ID." };
    return head("Connections", health ? `Checked ${ago(health.checked_at)}` : "The engine has not checked in yet.", `<button class="btn main" data-act="check">Check now</button>`) + `<div class="list">${NETWORKS.map((n) => `<div class="item plain"><div><h2>${NAMES[n]}${H[n]?.name ? `, ${h(H[n].name)}` : ""}</h2><p class="small ${H[n]?.error ? "bad" : "muted"}">${h(H[n]?.error ?? how[H[n]?.via] ?? need[n])}</p>${H[n]?.days_left != null ? `<p class="small ${H[n].days_left <= 10 ? "bad" : "muted"}">Access lasts ${H[n].days_left} more days</p>` : ""}</div><span class="${H[n]?.ok ? "ok" : "bad"}">${H[n]?.ok ? "Connected" : "Not connected"}</span></div>`).join("")}</div>
      <section class="block"><h2>Engine</h2><p class="muted">Runs on GitHub about every 30 minutes, with this app closed and your computer off. If something needs you, GitHub emails you.</p><p>${run ? `Last run ${ago(run.created_at)}: ${h(run.conclusion ?? run.status)}. <a href="${h(run.html_url)}" target="_blank" rel="noopener">See it on GitHub</a>` : "No run found. Give your token Actions read and write to see it here."}</p></section>`;
  },
  settings() {
    const s = settings.schedule, p = settings.plug;
    return head("Settings", "") + `<form id="settings"><section><h2>Posting times</h2><p class="muted">Each time is one post a day. Add, change or remove as many as you like.</p><div id="times">${s.times.map(timeRow).join("")}</div><div class="row"><button type="button" class="btn" data-act="addTime">Add a time</button></div><div class="grid"><div><label for="sz">Time zone</label><select id="sz" name="tz">${ZONES.map(([v, l]) => `<option value="${v}"${v === s.tz ? " selected" : ""}>${l}</option>`).join("")}</select></div></div><fieldset class="row">${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d, i) => `<label class="check"><input type="checkbox" name="day" value="${i}"${s.days.includes(i) ? " checked" : ""}>${d}</label>`).join("")}</fieldset>${queue().some((q) => !started(q)) ? `<label class="check"><input type="checkbox" name="move">Also move the posts already scheduled to these times, in the same order</label>` : ""}</section>
      <section class="block"><h2>Networks for new posts</h2><fieldset class="row">${NETWORKS.map((n) => `<label class="check"><input type="checkbox" name="net" value="${n}"${settings.networks.includes(n) ? " checked" : ""}>${NAMES[n]}</label>`).join("")}</fieldset></section>
      <section class="block"><h2>Follow-up comment</h2><p class="muted">Free Buffer cannot add comments, so put your link in the post itself. This only works for LinkedIn, and only if you connect it with its own token instead of Buffer.</p><div class="grid"><div><label for="pt">Comment</label><input id="pt" name="ptext" value="${h(p.text)}"></div><div><label for="pl">Link</label><input id="pl" name="plink" value="${h(p.link)}"></div><div><label for="pd">When</label><select id="pd" name="pdelay">${[[0, "Right away"], [0.5, "30 minutes later"], [1, "1 hour later"], [2, "2 hours later"], [4, "4 hours later"], ["", "Only when I press it"]].map(([v, l]) => `<option value="${v}"${String(p.delay_hours ?? "") === String(v) ? " selected" : ""}>${l}</option>`).join("")}</select></div></div></section><div class="row block"><button class="btn main">Save</button><button type="button" class="btn text" data-act="signout">Disconnect this browser</button></div></form>`;
  },
};

/* ---------- editor ---------- */
function open(id, at) {
  const p = id ? structuredClone(plain(posts.get(id))) : { id: null, text: "", visibility: "PUBLIC", media: [], media_type: "none", networks: [...settings.networks], plug: settings.plug.text || settings.plug.link ? { ...settings.plug } : undefined };
  p.networks = networksOf(p); p.media ??= []; ed = { p, folder: id ? posts.get(id)._folder : null, path: id ? posts.get(id)._path : null, tab: "all", files: new Map(), at: p.scheduled_at ? +new Date(p.scheduled_at) : at ? +at : null, before: id ? JSON.stringify(plain(posts.get(id))) : "" };
  draw(); $("#panel").showModal();
}
const src = async (m) => (ed.files.has(m.path) ? URL.createObjectURL(ed.files.get(m.path)) : picture(m.path)), local = (t) => { const d = new Date(t), p = (x) => String(x).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`; };
function draw() {
  const { p, folder, tab } = ed, lock = started(p), N = p.networks, cur = tab === "all" ? p.text : textFor(p, tab);
  $("#panel").innerHTML = `<div class="top"><h2>${folder === "queue" ? "Scheduled post" : folder === "drafts" ? "Draft" : "New post"}</h2><button class="btn text" data-act="close">Close</button></div><div class="edit"><div>
    ${lock ? `<p class="note small">Part of this post is already out or handed over, so the text is locked. To stop one that is ready to go out, delete it in Buffer.</p>` : ""}
    <fieldset class="row"${lock ? " disabled" : ""}><legend>Post to</legend>${NETWORKS.map((n) => `<label class="check"><input type="checkbox" data-net="${n}"${N.includes(n) ? " checked" : ""}>${NAMES[n]}</label>`).join("")}</fieldset>
    <div class="tabs" role="group" aria-label="Text for">${["all", ...N].map((n) => `<button type="button" data-tab="${n}" aria-pressed="${n === tab}">${n === "all" ? "All" : NAMES[n]}${p.overrides?.[n]?.text != null ? " (own text)" : ""}</button>`).join("")}</div>
    <label for="txt">${tab === "all" ? "Text" : `Text for ${NAMES[tab]}`}</label><textarea id="txt"${lock ? " readonly" : ""}>${h(cur)}</textarea><div id="counts" class="row small"></div>
    ${tab !== "all" && p.overrides?.[tab]?.text != null && !lock ? `<button class="btn text" data-act="same">Use the main text again</button>` : ""}
    ${lock ? "" : `<div class="part"><label class="drop small" id="edrop"><b>Add images</b><span class="muted small">Several make a carousel, up to 20 slides. Or one video, or a PDF for LinkedIn</span><input type="file" accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/quicktime,.pdf" multiple></label></div>`}<div class="pics" id="epics"></div><div id="eslides"></div>
    <div class="part"><label class="check"><input type="checkbox" id="plugOn"${p.plug && p.plug.enabled !== false ? " checked" : ""}${lock ? " disabled" : ""}>Follow-up comment on LinkedIn</label>${p.plug && p.plug.enabled !== false ? `<div class="grid"><div><label for="ptx">Comment</label><input id="ptx" data-plug="text" value="${h(p.plug.text)}"></div><div><label for="plk">Link</label><input id="plk" data-plug="link" value="${h(p.plug.link)}"></div></div>` : ""}</div></div>
    <div><h3>Preview${tab === "all" ? "" : `, ${NAMES[tab]}`}</h3><div class="seen" id="seen"></div><p class="small muted" id="pcount"></p>
    <div class="part">${N.map((n) => { const t = T(p, n), w = word(p, n); return `<div class="net"><span><b>${NAMES[n]}</b> <span class="${w[0]}">${folder === "queue" ? w[1] : ""}</span>${t.error ? `<br><span class="bad">${h(t.error)}</span>` : ""}</span><span class="row">${/^https:/.test(t.url ?? "") ? `<a href="${h(t.url)}" target="_blank" rel="noopener">Open</a>` : ""}${["failed", "check"].includes(t.status) ? `${t.status === "check" ? `<button class="btn" data-act="live" data-net="${n}">It is live</button>` : ""}<button class="btn" data-act="retry" data-net="${n}">Retry</button><button class="btn text" data-act="skip" data-net="${n}">Skip</button>` : ""}</span></div>`; }).join("")}</div>
    ${lock ? "" : `<div class="part"><label for="at">Date and time, your time zone</label><input id="at" type="datetime-local" value="${ed.at ? local(ed.at) : ""}"><p class="small muted" id="there"></p></div>`}</div></div>
    <div class="foot"><div class="row">${folder ? `<button class="btn text" data-act="delete">Delete</button>` : ""}</div><div class="row">${lock ? "" : `<button class="btn" data-act="draft">${folder === "queue" ? "Move to drafts" : "Save draft"}</button><button class="btn" data-act="now">Publish now</button><button class="btn" data-act="slot">Next open slot</button><button class="btn main" data-act="schedule">${folder === "queue" ? "Save" : "Schedule"}</button>`}</div></div>`;
  there(); live(); media(); if ($("#edrop")) bindDrop($("#edrop"), editFiles);
}
function there() { const e = $("#there"), tz = settings.schedule.tz; if (e) e.textContent = ed.at ? `${when(ed.at)} for you. ${ampm(parts(ed.at, tz).time)} in ${ZONES.find((z) => z[0] === tz)?.[1] ?? tz}.` : ""; }
function live() {
  const { p, tab } = ed, show = tab === "all" ? p.networks[0] ?? "linkedin" : tab;
  $("#counts").innerHTML = p.networks.map((n) => { const len = lengthFor(n, textFor(p, n)), over = len > LIMITS[n]; return `<span class="${over ? "bad" : "muted"}">${NAMES[n]} ${len} of ${LIMITS[n]}</span>${over && n === "x" ? `<button class="btn text" type="button" data-act="short">Shorten for X</button>` : ""}`; }).join("");
  const box = $("#seen"), im = $(".slides", box); box.innerHTML = `<p>${h(textFor(p, show)) || '<span class="muted">Your text shows here.</span>'}</p>`; if (im) box.append(im);
}
async function media() {
  const { p } = ed, lock = started(p), pic = (f) => /\.(jpe?g|png|gif|webp)$/i.test(f), net = ed.tab === "all" ? null : ed.tab, many = p.media.length > 1 && p.media_type === "image";
  $("#epics").innerHTML = p.media.map((m, i) => `<div class="tile" data-i="${i}"${many && !lock ? ` draggable="true" tabindex="0" role="group" aria-label="Slide ${i + 1} of ${p.media.length}. Use the left and right arrow keys to move it."` : ""}>${pic(m.path) ? `<img class="pic" alt="">` : `<span class="pic file">${h(m.path.split(".").pop().toUpperCase())}</span>`}<span class="small muted">${many ? i + 1 : ""}</span>${lock ? "" : `<button type="button" class="small" data-act="unpic" data-i="${i}">Remove</button>`}</div>`).join("");
  $("#eslides").innerHTML = many ? `<p class="small muted">Drag slides to change their order. The first one is the cover.</p>${p.networks.includes("linkedin") ? `<fieldset class="row"${lock ? " disabled" : ""}><legend>On LinkedIn</legend><label class="check"><input type="radio" name="lis" value="swipe"${p.li_style !== "grid" ? " checked" : ""}>Swipeable slides</label><label class="check"><input type="radio" name="lis" value="grid"${p.li_style === "grid" ? " checked" : ""}>Photo grid</label></fieldset>` : ""}${p.networks.filter((n) => p.media.length > MAX_IMAGES[n] && !(n === "linkedin" && p.li_style !== "grid")).map((n) => `<p class="small wait">${NAMES[n]} takes ${MAX_IMAGES[n]}, so it gets the first ${MAX_IMAGES[n]} slides.</p>`).join("")}` : "";
  const im = $$("#epics .tile img"), urls = await Promise.all(p.media.map((m) => (pic(m.path) ? src(m).catch(() => "") : ""))); if (ed?.p !== p || !$("#seen")) return;
  p.media.filter((m) => pic(m.path)).forEach((m, k) => { im[k].src = urls[p.media.indexOf(m)]; });
  const show = urls.slice(0, net && !(net === "linkedin" && p.li_style !== "grid") ? MAX_IMAGES[net] : 20).filter(Boolean); $("#seen .slides")?.remove(); if (!show.length) return;
  const e = document.createElement("div"); e.className = "slides"; e.tabIndex = show.length > 1 ? 0 : -1; e.innerHTML = show.map((u, i) => `<img src="${u}" alt="Slide ${i + 1}">`).join(""); $("#seen").append(e);
  $("#pcount").textContent = show.length > 1 ? `${show.length} slides, scroll sideways` : "";
}
function moveSlide(from, to) { const m = ed.p.media; if (started(ed.p) || to < 0 || to >= m.length || from === to) return; m.splice(to, 0, m.splice(from, 1)[0]); return media().then(() => $(`#epics .tile[data-i="${to}"]`)?.focus()); }
/** Makes images at most 2000 px wide and saves them as JPEG, so uploads are quick and every network accepts them. */
async function shrink(f) {
  if (f.type === "image/gif" || !f.type.startsWith("image/")) return f;
  const b = await createImageBitmap(f), k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement("canvas"); c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
  const x = c.getContext("2d"); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--color-paper"); x.fillRect(0, 0, c.width, c.height); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, c.width, c.height);
  return new Promise((ok, no) => c.toBlob((o) => (o ? ok(o) : no(new Error("Could not read " + f.name))), "image/jpeg", 0.9));
}
const pathFor = async (b, name) => { const d = await crypto.subtle.digest("SHA-1", await b.arrayBuffer()), x = [...new Uint8Array(d)].slice(0, 8).map((v) => v.toString(16).padStart(2, "0")).join(""); return `media/shared/${x}.${b.type === "image/jpeg" ? "jpg" : (name.split(".").pop() || "bin").toLowerCase()}`; };
async function editFiles(files) {
  const { p } = ed, L = [...files], kind = (f) => (f.type.startsWith("image/") ? "image" : f.type.startsWith("video/") ? "video" : /pdf$/.test(f.type + f.name) ? "document" : null), kinds = new Set(L.map(kind)); if (p.media.length) kinds.add(p.media_type);
  if (kinds.has(null) || kinds.size > 1) return toast("Use one kind of file per post: images, one video or one PDF."); const k = [...kinds][0]; if (k !== "image" && L.length + p.media.length > 1) return toast("Only one video or PDF per post."); if (L.some((f) => f.size > 40e6 && k !== "image")) return toast("Keep videos and PDFs under 40 MB.");
  for (const f of L) { const b = await shrink(f), path = await pathFor(b, f.name); ed.files.set(path, b); if (!p.media.some((m) => m.path === path)) p.media.push({ path }); if (k === "document") p.media_title = f.name.replace(/\.\w+$/, ""); }
  if (p.media.length > 20) { p.media.length = 20; toast("A post holds 20 slides at most. The rest were left out."); }
  p.media_type = k; draw();
}
function bindDrop(z, fn) { if (!z) return; const i = $("input", z); ["dragover", "dragleave", "drop"].forEach((e) => z.addEventListener(e, (x) => { x.preventDefault(); z.classList.toggle("over", e === "dragover"); if (e === "drop") dropped(x.dataTransfer).then(fn).catch((r) => toast(r.message)); })); i.onchange = () => Promise.resolve(fn(i.files)).catch((r) => toast(r.message)); }

const same = (p, skip) => queue().find((q) => q.id !== skip && q.text.trim() === p.text.trim() && p.text.trim());
async function save(folder, at) {
  const { p } = ed, old = ed.path;
  if (folder === "queue") { if (!p.networks.length) throw new Error("Pick at least one network."); for (const n of p.networks) { const x = problem(p, n); if (x) throw new Error(x); } if (!at || Number.isNaN(at)) throw new Error("Pick a date and time."); const twin = same(p, p.id); if (twin && !confirm(`The same text is already scheduled for ${when(twin.scheduled_at)}. X can limit accounts that repeat posts. Schedule it anyway?`)) return false; }
  p.id ??= newId(); p.updated_at = iso(); if (folder === "queue") Object.assign(p, { status: "pending", scheduled_at: iso(at) }); else { p.status = "draft"; delete p.scheduled_at; delete p.targets; }
  if (!p.media.length) p.media_type = "none";
  const get = async (f) => ed.files.get(f) ?? G.blob(G.tree.get(f)), made = p.media_type === "image" ? await prepare(p.media, get, pathFor, { networks: p.networks, swipe: p.li_style !== "grid" }) : null;
  if (made) { p.media = made.media; made.files.forEach((f, k) => ed.files.set(k, f)); } if (made?.pdf) p.linkedin_pdf = made.pdf; else delete p.linkedin_pdf;
  const keep = new Set([...filesOf(p), ...[...posts.values()].filter((x) => x.id !== p.id && x._folder !== "posted").flatMap(filesOf)]), gone = ed.before ? filesOf(JSON.parse(ed.before)).filter((f) => !keep.has(f)) : [];
  const up = []; for (const f of filesOf(p)) if (ed.files.has(f) && !G.tree.has(f)) up.push({ path: f, sha: await G.upload(ed.files.get(f)) });
  await G.commit(`${folder === "queue" ? "Schedule" : "Save draft"} ${p.id}`, async (tree) => {
    if (old && tree.has(old)) { const now = JSON.parse(await (await G.blob(tree.get(old))).text()); if (started(now) && !started(JSON.parse(ed.before))) throw new Error("This post was sent while you were editing it. Close and open it again."); } else if (old) throw new Error("This post has already gone out.");
    return [...(old && old !== `${folder}/${p.id}.json` ? [{ path: old, del: true }] : []), ...gone.filter((f) => tree.has(f)).map((path) => ({ path, del: true })), ...up, file(folder, p)];
  });
  return true;
}
/** Changes one network's state on the newest copy of a post. */
async function target(id, net, patch) { await G.commit(`Update ${id}`, async (tree) => { const path = `queue/${id}.json`; if (!tree.has(path)) throw new Error("This post has already moved on."); const p = JSON.parse(await (await G.blob(tree.get(path))).text()); p.targets ??= {}; p.targets[net] = patch; p.status = "pending"; return [{ path, text: JSON.stringify(p, null, 2) + "\n" }]; }); }
const go = async (action, id) => { try { await G.dispatch(action, id); return true; } catch { return false; } };

/* ---------- bulk ---------- */
async function bulkAdd(files) {
  const L = [...files].filter((f) => /^image\/(png|jpeg|webp)$/.test(f.type)).slice(0, 400), bad = [], sets = new Map(), D = bulk.designs, next = () => "d" + (D.reduce((a, d) => Math.max(a, +d.id.slice(1)), 0) + 1);
  L.sort((a, b) => (a.folder ?? "").localeCompare(b.folder ?? "") || a.name.localeCompare(b.name, undefined, { numeric: true }));
  for (const [i, f] of L.entries()) {
    toast(`Preparing ${i + 1} of ${L.length}`);
    try {
      const b = await shrink(f), slide = { path: await pathFor(b, f.name), file: b, url: URL.createObjectURL(b) }, set = f.folder && sets.get(f.folder);
      if (set && set.slides.length < 20) { set.slides.push(slide); continue; } if (D.some((d) => d.slides[0].path === slide.path)) continue;
      const d = { id: next(), name: (f.folder || f.name.replace(/\.\w+$/, "")).replace(/[_-]+/g, " ").trim(), slides: [slide], posts: [] }; D.push(d); if (f.folder) sets.set(f.folder, d);
    } catch { bad.push(f.name); }
  }
  render(); toast(bad.length ? `Could not read: ${bad.join(", ")}` : `${L.length} images added`);
}
/** Files dropped inside a folder carry its name, so each folder becomes one carousel. */
async function dropped(dt) {
  const roots = [...(dt.items ?? [])].map((i) => i.webkitGetAsEntry?.()).filter(Boolean); if (!roots.some((e) => e.isDirectory)) return [...dt.files];
  const out = [], walk = async (e, folder) => { if (e.isFile) { const f = await new Promise((ok, no) => e.file(ok, no)); if (folder) f.folder = folder; out.push(f); } else { const r = e.createReader(); for (;;) { const L = await new Promise((ok, no) => r.readEntries(ok, no)); if (!L.length) break; const hasDirs = L.some((x) => x.isDirectory); for (const x of L) await walk(x, x.isFile && !hasDirs ? e.name : null); } } };
  for (const e of roots) await walk(e, null); return out;
}
const join = (into, from) => { into.slides.push(...from.slides); into.posts = []; bulk.designs = bulk.designs.filter((d) => d !== from); };
const nextBatch = () => { const out = []; let n = 0; for (const d of bulk.designs.filter((x) => !x.posts.length)) { if (out.length && n + d.slides.length > 20) break; out.push(d); n += d.slides.length; } return out; };
const brief = (list) => `Write social posts for my design portfolio. I am RK Lokesh, a product designer for SaaS startups. My readers are founders and heads of design. I am attaching the images; match each one by its title. Where a design has several slides, they are one carousel: read them in order and write about the whole set.

For every design write ${bulk.per} post${bulk.per > 1 ? `s, each with a different angle (for example: the problem it solves, one design decision, a tip founders can copy, a question to the reader). They go out weeks apart, so none may read like a rewrite of another` : ""}.

Return only a JSON array in exactly this shape:
[{"id": "d1", "posts": [{"text": "...", "x": "..."}]}]

text: for LinkedIn, Instagram and Facebook. 40 to 120 words, short paragraphs, a first line that earns the click, and 2 or 3 hashtags at the end, never more than 5. No links.
x: the same idea in under 240 characters, no hashtags.
Plain words, no emoji. These are concept designs unless the title says client. Never invent results, numbers, clients or testimonials.

Designs:
${list.map((d) => `- id: ${d.id} | title: ${d.name}${d.slides.length > 1 ? ` | carousel, ${d.slides.length} slides` : ""}`).join("\n")}`;
async function bulkGo() {
  const order = mix(bulk.designs), nets = $$('input[name="bnet"]:checked').map((x) => x.value); if (!nets.length) throw new Error("Pick at least one network.");
  const texts = new Set(queue().map((p) => p.text.trim())), twins = order.filter((o) => { const t = texts.has(o.text.trim()); texts.add(o.text.trim()); return t; }).length; if (twins && !confirm(`${twins} captions are repeated word for word. X can limit accounts that repeat posts. Schedule them anyway?`)) return;
  const at = openSlots(order.length, queue().map((p) => new Date(p.scheduled_at)), settings.schedule); if (at.length < order.length) throw new Error("Set your posting times in Settings first.");
  bulk.busy = true; const say = (t) => { const e = $("#bp"); if (e) e.textContent = t; }; $('[data-act="bulkGo"]').disabled = true;
  try {
    const used = [...new Set(order.map((o) => o.design))], up = new Map(); let k = 0;
    for (const d of used) { say(`Preparing ${++k} of ${used.length}`); const own = new Map(d.slides.map((x) => [x.path, x.file])); d.ready = await prepare(d.slides.map((x) => ({ path: x.path, alt: d.name })), async (f) => own.get(f), pathFor, { networks: nets, swipe: true }); d.files = new Map([...own, ...d.ready.files]); }
    const made = order.map((o, i) => { const long = !o.x && lengthFor("x", o.text) > 280, x = o.x || (long ? shortenForX(o.text) : ""); return { id: newId(i + 1), text: o.text, visibility: "PUBLIC", networks: nets, ...(x && nets.includes("x") ? { overrides: { x: { text: x } } } : {}), media_type: "image", media_title: o.design.name, media: o.design.ready.media, ...(o.design.ready.pdf ? { linkedin_pdf: o.design.ready.pdf } : {}), ...(settings.plug.text || settings.plug.link ? { plug: { ...settings.plug } } : {}), status: "pending", scheduled_at: iso(at[i]), updated_at: iso() }; });
    for (const p of made) for (const n of nets) { const x = problem(p, n); if (x) throw new Error(`"${p.text.slice(0, 40)}": ${x}`); }
    const files = [...new Map(used.flatMap((d) => [...d.files]))]; let n = 0;
    await G.many(files, async ([path, f]) => { up.set(path, (bulk.sent ??= new Map()).get(path) ?? G.tree.get(path) ?? (await G.upload(f))); bulk.sent.set(path, up.get(path)); say(`Uploading ${++n} of ${files.length}`); }, 3);
    say("Saving"); await G.commit(`Schedule ${made.length} posts`, async () => [...[...up].map(([path, sha]) => ({ path, sha })), ...made.map((p) => file("queue", p))]);
    bulk = { designs: [], per: bulk.per, busy: false }; await load(); location.hash = "plan"; render(); toast(`${made.length} posts scheduled, until ${when(at.at(-1))}`);
  } finally { bulk.busy = false; const b = $('[data-act="bulkGo"]'); if (b) b.disabled = false; }
}

/* ---------- actions ---------- */
const done = async (msg) => { $("#panel").close(); ed = null; await load(); render(); toast(msg); };
const A = {
  demo: async () => { G.saveCfg({ demo: true, token: "demo" }); await load(); render(); },
  new: (e) => open(null, e.dataset.at), close: () => { $("#panel").close(); ed = null; }, more: () => { days += 28; render(); }, older: () => { shown += 60; render(); },
  draft: async () => { if (await save("drafts")) await done("Saved to drafts"); },
  schedule: async () => { const t = +new Date($("#at").value); if (t < Date.now() - 6e4) throw new Error("That time has passed. Pick a later one, or press Publish now."); if (await save("queue", t)) { if (t < Date.now() + 36e5) go("publish"); await done("Scheduled for " + when(t)); } },
  slot: async () => { const [t] = openSlots(1, queue().filter((q) => q.id !== ed.p.id).map((p) => new Date(p.scheduled_at)), settings.schedule); if (!t) throw new Error("Set your posting times in Settings first."); if (await save("queue", t)) await done("Scheduled for " + when(t)); },
  now: async () => { if (!confirm(`Publish now to ${ed.p.networks.map((n) => NAMES[n]).join(", ")}?`)) return; if (await save("queue", Date.now())) await done((await go("publish")) ? "Publishing. It is live in a few minutes." : "Queued for the next run, within about 30 minutes. Give your token Actions read and write to publish at once."); },
  delete: async () => { const { p, path } = ed; if (!confirm(started(p) ? "Remove this from your list? Anything already out or in Buffer stays there." : "Delete this post for good?")) return; await G.commit(`Delete ${p.id}`, async (tree) => { const used = new Set([...posts.values()].filter((x) => x.id !== p.id && x._folder !== "posted").flatMap(filesOf)); return [{ path, del: true }, ...filesOf(p).filter((f) => !used.has(f) && tree.has(f)).map((path) => ({ path, del: true }))]; }); await done("Deleted"); },
  same: () => { delete ed.p.overrides[ed.tab]; draw(); }, short: () => { ed.p.overrides = { ...ed.p.overrides, x: { text: shortenForX(textFor(ed.p, "x")) } }; ed.tab = "x"; draw(); }, unpic: (e) => { if (started(ed.p)) return; ed.p.media.splice(+e.dataset.i, 1); draw(); },
  retry: async (e) => { if (T(ed.p, e.dataset.net).status === "check" && !confirm(`Have you looked at ${NAMES[e.dataset.net]} and the post is not there?`)) return; await target(ed.p.id, e.dataset.net, { status: "scheduled" }); go("publish"); await done("It will be sent again in a few minutes"); },
  live: async (e) => { await target(ed.p.id, e.dataset.net, { ...T(ed.p, e.dataset.net), status: "posted", posted_at: iso(), error: null }); await done("Marked as posted"); }, skip: async (e) => { await target(ed.p.id, e.dataset.net, { status: "skipped" }); await done(`Skipped ${NAMES[e.dataset.net]}`); },
  plug: async (e) => toast((await go("plug", e.dataset.id)) ? "Adding the comment. It shows in a few minutes." : "Give your token Actions read and write first."), check: async () => toast((await go("check")) ? "Checking. Come back in a minute." : "Give your token Actions read and write first."),
  group: () => { for (const s of numbered(bulk.designs)) { const [a, ...rest] = s; a.d.name = a.name; rest.forEach((x) => join(a.d, x.d)); } render(); toast("Grouped into carousels"); },
  split: (e) => { const i = bulk.designs.findIndex((d) => d.id === e.dataset.id), d = bulk.designs[i]; let n = bulk.designs.reduce((a, x) => Math.max(a, +x.id.slice(1)), 0); bulk.designs.splice(i, 1, ...d.slides.map((x, k) => ({ id: k ? "d" + ++n : d.id, name: `${d.name}, slide ${k + 1}`, slides: [x], posts: [] }))); render(); },
  addTime: () => { const l = readTimes(); $("#times").insertAdjacentHTML("beforeend", timeRow(["08:30", "11:30", "14:30", "18:30", "21:00", "06:00"].find((x) => !l.includes(x)) ?? "12:00")); mine(); }, dropTime: (e) => { if ($$("#times .time").length < 2) return toast("Keep at least one time."); e.closest(".time").remove(); mine(); },
  undesign: (e) => { bulk.designs = bulk.designs.filter((d) => d.id !== e.dataset.id); render(); }, bulkGo,
  brief: async () => { const L = nextBatch(); if (!L.length) return toast("Every design has its captions."); await navigator.clipboard.writeText(brief(L)); toast(`Copied. Paste it into Claude and attach these: ${L[0].name} to ${L.at(-1).name}`, 9000); }, answer: async () => { const n = readAnswer($("#answer").value, bulk.designs); render(); toast(`${n} captions added`); },
  signout: () => { localStorage.removeItem("sch2-cfg"); location.reload(); },
};
document.addEventListener("click", async (e) => {
  const o = e.target.closest("[data-open]"); if (o) return open(o.dataset.open);
  const t = e.target.closest("[data-tab]"); if (t) { ed.tab = t.dataset.tab; return draw(); }
  const b = e.target.closest("[data-act]"); if (!b) return; b.disabled = true;
  try { await A[b.dataset.act](b); } catch (x) { toast(x.message, 7000); } b.disabled = false;
});
document.addEventListener("input", (e) => { const t = e.target; if (t.id === "txt") { if (ed.tab === "all") ed.p.text = t.value; else (ed.p.overrides ??= {})[ed.tab] = { text: t.value }; live(); } if (t.dataset.plug) ed.p.plug[t.dataset.plug] = t.value; });
document.addEventListener("change", (e) => { const t = e.target; if (t.dataset.net && t.type === "checkbox") { ed.p.networks = $$("input[data-net]:checked").map((x) => x.dataset.net); if (!["all", ...ed.p.networks].includes(ed.tab)) ed.tab = "all"; ed.at = +new Date($("#at").value) || ed.at; draw(); } if (t.id === "plugOn") { if (t.checked) ed.p.plug = { ...settings.plug, ...ed.p.plug, enabled: true }; else if (ed.p.plug) ed.p.plug.enabled = false; draw(); } if (t.id === "sz" || t.closest(".time")) mine(); if (t.name === "lis") { ed.p.li_style = t.value; media(); } if (t.id === "at") { ed.at = +new Date(t.value); there(); } if ("per" in t.dataset) bulk.per = +t.value; });
document.addEventListener("submit", async (e) => {
  e.preventDefault(); const f = e.target, d = new FormData(f), b = $("button.main", f); b.disabled = true;
  try {
    if (f.id === "login") { const [owner, repo] = d.get("repo").replace(/^.*github\.com\//, "").replace(/\.git$/, "").split("/"); G.saveCfg({ owner: owner?.trim(), repo: repo?.trim(), token: d.get("token").trim() }); await load(); render(); }
    if (f.id === "settings") { const times = readTimes(); if (new Set(times).size < times.length) throw new Error("Two of your times are the same."); if (!d.getAll("day").length) throw new Error("Pick at least one day."); const next = { ...raw, schedule: { times: [...new Set(times)].sort(), tz: d.get("tz"), days: d.getAll("day").map(Number) }, networks: d.getAll("net"), plug: { text: d.get("ptext"), link: d.get("plink"), delay_hours: d.get("pdelay") === "" ? null : +d.get("pdelay") } }; let moved = 0; await G.commit("Update settings", async (tree) => {
      const out = [{ path: "config/settings.json", text: JSON.stringify(next, null, 2) + "\n" }]; moved = 0; if (!d.get("move")) return out;
      const now = (await G.many([...tree].filter(([p]) => /^queue\/[^/]+\.json$/.test(p)), async ([, sha]) => JSON.parse(await (await G.blob(sha)).text()))).sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at)), free = now.filter((p) => !Object.values(p.targets ?? {}).some((t) => t.status && t.status !== "scheduled")), at = openSlots(free.length, now.filter((p) => !free.includes(p)).map((p) => new Date(p.scheduled_at)), next.schedule);
      free.forEach((p, i) => { if (at[i] && iso(at[i]) !== p.scheduled_at) { out.push(file("queue", { ...p, scheduled_at: iso(at[i]) })); moved++; } }); return out; });
    await load(); render(); toast(moved ? `Saved, and ${moved} posts moved to the new times` : "Saved"); }
  } catch (x) { if (f.id === "login") $(".bad", f).textContent = x.message; else toast(x.message, 7000); } b.disabled = false;
});
/* Reorder slides, and put designs together in Bulk add. */
let slide = null, tile = null; document.addEventListener("dragstart", (e) => { slide = e.target.closest?.("#epics .tile")?.dataset.i ?? null; tile = e.target.closest?.("[data-design]")?.dataset.design ?? null; });
document.addEventListener("dragover", (e) => { if ((slide != null && e.target.closest?.("#epics .tile")) || (tile && e.target.closest?.("[data-design]"))) e.preventDefault(); });
document.addEventListener("drop", (e) => { const a = e.target.closest?.("#epics .tile"), b = e.target.closest?.("[data-design]"); if (slide != null && a) { e.preventDefault(); moveSlide(+slide, +a.dataset.i); } if (tile && b && b.dataset.design !== tile) { e.preventDefault(); const f = (id) => bulk.designs.find((d) => d.id === id), into = f(b.dataset.design), from = f(tile); if (into.slides.length + from.slides.length > 20) toast("A carousel holds 20 slides at most."); else { join(into, from); render(); toast(`${into.name} now has ${into.slides.length} slides`); } } slide = tile = null; });
document.addEventListener("keydown", (e) => { const t = e.target.closest?.("#epics .tile"); if (t && e.target === t && ["ArrowLeft", "ArrowRight"].includes(e.key)) { e.preventDefault(); moveSlide(+t.dataset.i, +t.dataset.i + (e.key === "ArrowLeft" ? -1 : 1)); } });
/* Drag a post to an open slot, or onto another post to swap their times. */
let drag; document.addEventListener("dragstart", (e) => { drag = e.target.closest?.("[data-open]")?.dataset.open; }); document.addEventListener("dragover", (e) => { const s = e.target.closest?.(".slot"); if (drag && s) { e.preventDefault(); $$(".slot.over").forEach((x) => x.classList.remove("over")); s.classList.add("over"); } }); document.addEventListener("dragend", () => { drag = null; $$(".slot.over").forEach((x) => x.classList.remove("over")); });
document.addEventListener("drop", async (e) => { const s = e.target.closest?.(".slot"), id = drag; drag = null; if (!s || !id || s.dataset.open === id) return; e.preventDefault(); try { const a = posts.get(id), b = s.dataset.open && posts.get(s.dataset.open), at = b ? b.scheduled_at : iso(+s.dataset.at); if (started(a) || (b && started(b))) throw new Error("That post is already on its way."); await G.commit(`Move ${id}`, async (tree) => { const fresh = async (p) => { const path = `queue/${p.id}.json`; if (!tree.has(path)) throw new Error("That post has already gone out."); const n = JSON.parse(await (await G.blob(tree.get(path))).text()); if (started(n)) throw new Error("That post is already on its way."); return n; }; const x = await fresh(a), out = [file("queue", { ...x, scheduled_at: at })]; if (b) out.push(file("queue", { ...(await fresh(b)), scheduled_at: x.scheduled_at })); return out; }); await load(); render(); toast(b ? "Swapped" : "Moved to " + when(at)); } catch (x) { toast(x.message); } });
addEventListener("hashchange", () => G.cfg.token && (render(), scrollTo(0, 0))); addEventListener("beforeunload", (e) => { if (bulk.designs.length || $("#panel").open) e.preventDefault(); });
$("#panel").addEventListener("cancel", (e) => { if (ed && ed.before !== JSON.stringify(ed.p) && ed.p.text && !confirm("Close without saving?")) e.preventDefault(); });
setInterval(() => { if (G.cfg.token && !drag && !document.hidden && !$("#panel").open && !bulk.busy && view !== "settings" && view !== "bulk") refresh(true); }, 120000);
if (new URLSearchParams(location.search).has("demo")) G.saveCfg({ demo: true, token: "demo" });
if (G.cfg.token) { $("#app").innerHTML = `<p class="login">Loading your posts…</p>`; load().then(() => { render(); nudge(); }).catch((e) => login(e.message)); } else login();
