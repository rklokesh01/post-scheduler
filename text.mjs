// Shared by the app and the engine, so both count and check text the same way.
export const NETWORKS = ["linkedin", "x", "instagram", "facebook"];
export const NAMES = { linkedin: "LinkedIn", x: "X", instagram: "Instagram", facebook: "Facebook" };
/** These three have no way for a tool to post full-size work, so the app prepares everything and you paste it in. */
export const HAND = ["dribbble", "behance", "contra"];
export const HAND_NAMES = { dribbble: "Dribbble", behance: "Behance", contra: "Contra" };
export const handOf = (post) => (Array.isArray(post.hand) ? post.hand.filter((n) => HAND.includes(n)) : []);
/** Title, description and tags for a portfolio site. Dribbble does not allow contact details or links in a shot, so they never go in there. */
export function handCopy(post, net, signature = "") {
  const text = textFor(post, "linkedin"), tags = [...new Set((text.match(/#[\p{L}\p{N}_]+/gu) ?? []).map((t) => t.slice(1).toLowerCase()).concat("uidesign", "productdesign", "saas"))].slice(0, 10);
  let body = text.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/[ \t]+/g, " ").replace(/ +\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (net !== "behance") body = body.split("\n").filter((l) => !/@|https?:|\bDM\b/i.test(l)).join("\n").replace(URL_RE, "").trim(); else if (signature) body += "\n\n" + signature;
  return { title: (post.media_title || body.split("\n")[0] || "Untitled").slice(0, 64), body, tags: tags.join(", ") };
}
export const LIMITS = { linkedin: 3000, x: 280, instagram: 2200, facebook: 5000 };
export const MAX_IMAGES = { linkedin: 9, x: 4, instagram: 10, facebook: 10 };
const URL_RE = /https?:\/\/[^\s]+|\b(?:[a-z0-9-]+\.)+(?:com|dev|io|co|design|app|studio|net|org|ai|me|in|so)\b(?:\/[^\s]*)?/gi;

/** X counts links as 23 characters, and emoji and most Asian characters as 2. */
export function xLength(text) {
  const links = text.match(URL_RE)?.length ?? 0, rest = text.replace(URL_RE, "").normalize("NFC");
  let n = links * 23;
  for (const { segment } of new Intl.Segmenter("en", { granularity: "grapheme" }).segment(rest)) {
    if (/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment) && !/^[\d#*©®™]$/u.test(segment)) { n += 2; continue; }
    for (const ch of segment) { const c = ch.codePointAt(0); n += c <= 4351 || (c >= 8192 && c <= 8205) || (c >= 8208 && c <= 8223) || (c >= 8242 && c <= 8247) ? 1 : 2; }
  }
  return n;
}
export const lengthFor = (net, text) => (net === "x" ? xLength(text) : text.length);
/** Posts made by the first version of the scheduler have no networks field. They stay LinkedIn-only. */
export const networksOf = (post) => (Array.isArray(post.networks) ? post.networks.filter((n) => NETWORKS.includes(n)) : ["linkedin"]);
export const textFor = (post, net) => (post.overrides?.[net]?.text ?? post.text ?? "").trim();

/** What one network really gets from a set of slides. LinkedIn gets the PDF, so people can swipe it. X takes the first four. */
export function mediaFor(post, net) {
  const media = post.media ?? [], type = media.length ? post.media_type : "none";
  if (type !== "image") return { type, items: media, title: post.media_title };
  if (net === "linkedin" && post.linkedin_pdf && media.length > 1) return { type: "document", items: [{ path: post.linkedin_pdf }], cover: media[0].path, title: (post.media_title || textFor(post, net).split("\n")[0] || "Slides").slice(0, 58) };
  return { type, items: media.slice(0, MAX_IMAGES[net]).map((m) => ({ ...m, path: (net === "instagram" && m.ig) || m.path })) };
}
/** Every file a post needs, so none is deleted too early or left behind. */
export const filesOf = (post) => [...(post.media ?? []).flatMap((m) => [m.path, m.ig]), post.linkedin_pdf].filter((f) => f?.startsWith("media/"));

export function problem(post, net) {
  const text = textFor(post, net), len = lengthFor(net, text), media = post.media ?? [], type = media.length ? post.media_type : "none";
  if (!text && !media.length) return "Write something first.";
  if (len > LIMITS[net]) return `${NAMES[net]} allows ${LIMITS[net]} characters. This has ${len}.`;
  if (net === "instagram") {
    if (!media.length) return "Instagram needs an image. Add one, or turn Instagram off.";
    if (media.some((m) => /\.gif$/i.test(m.path))) return "Instagram does not take GIFs. Use a still image, or turn Instagram off.";
    const tags = (text.match(/#[\p{L}\p{N}_]+/gu) ?? []).length; if (tags > 5) return `Instagram allows 5 hashtags. This has ${tags}.`;
  }
  if (type === "document" && net !== "linkedin") return `${NAMES[net]} cannot show documents. Use images, or turn ${NAMES[net]} off.`;
  if (media.length > 20) return "Use 20 slides or fewer.";
  return null;
}
/** Shortens at the end of a sentence where it can, and keeps the last link. */
export function shortenForX(text) {
  if (xLength(text) <= 280) return text;
  const link = (text.match(/https?:\/\/[^\s]+/g) ?? []).pop(), room = 280 - (link ? 25 : 0);
  const body = link ? text.replace(link, "").trim() : text.trim();
  let out = "";
  for (const { segment } of new Intl.Segmenter("en", { granularity: "sentence" }).segment(body)) { if (xLength((out + segment).trim()) > room) break; out += segment; }
  if (!out.trim()) { for (const w of body.split(/(\s+)/)) { if (xLength(out + w) > room - 2) break; out += w; } out = out.trimEnd() + "…"; }
  return out.trim() + (link ? "\n\n" + link : "");
}
export function shortCode(id) {
  const m = /^\d{4}(\d{4})-\d+-(\w+)$/.exec(id || "");
  return m ? `li${m[1]}${m[2].slice(0, 3)}` : "li" + String(id || "").toLowerCase().replace(/[^a-z0-9]/g, "").slice(-7);
}
export function addUtm(link, id) {
  if (!link) return "";
  try {
    const had = /^https?:\/\//.test(link), u = new URL(had ? link : "https://" + link);
    if (!u.searchParams.has("utm_campaign")) u.searchParams.set("utm_campaign", shortCode(id));
    return had ? u.toString() : u.toString().replace(/^https:\/\//, "");
  } catch { return link; }
}
export function plugText(plug, id) {
  const link = addUtm((plug?.link || "").trim(), id), t = (plug?.text || "").trim();
  return link ? (t.includes("{link}") ? t.replace("{link}", link) : (t + "\n" + link).trim()) : t;
}
