// Shared by the app and the engine, so both count and check text the same way.
export const NETWORKS = ["linkedin", "x", "facebook"];
export const NAMES = { linkedin: "LinkedIn", x: "X", facebook: "Facebook" };
export const LIMITS = { linkedin: 3000, x: 280, facebook: 5000 };
export const MAX_IMAGES = { linkedin: 20, x: 4, facebook: 10 };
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

export function problem(post, net) {
  const text = textFor(post, net), len = lengthFor(net, text), media = post.media ?? [], type = media.length ? post.media_type : "none";
  if (!text && !media.length) return "Write something first.";
  if (len > LIMITS[net]) return `${NAMES[net]} allows ${LIMITS[net]} characters. This has ${len}.`;
  if (type === "document" && net !== "linkedin") return `${NAMES[net]} cannot show documents. Use images, or turn ${NAMES[net]} off.`;
  if (type === "image" && media.length > MAX_IMAGES[net]) return `${NAMES[net]} allows ${MAX_IMAGES[net]} images. This has ${media.length}.`;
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
