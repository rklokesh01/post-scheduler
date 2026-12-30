/* Turns one set of slides into what each network needs. Everything happens in the browser. */
const toJpeg = (c) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("Could not make the image"))), "image/jpeg", 0.9));
/** Adds space in the slide's own edge colour until it has the wanted shape. Never crops. */
async function pad(im, ratio) {
  const r = im.width / im.height, c = document.createElement("canvas"); c.width = r < ratio ? Math.round(im.height * ratio) : im.width; c.height = r > ratio ? Math.round(im.width / ratio) : im.height;
  const x = c.getContext("2d"); x.drawImage(im, 1, 1, 1, 1, 0, 0, c.width, c.height); x.drawImage(im, Math.round((c.width - im.width) / 2), Math.round((c.height - im.height) / 2)); return toJpeg(c);
}
/** One JPEG per page, stored as it is. */
export async function pdf(jpegs) {
  const enc = new TextEncoder(), parts = [], at = []; let size = 0; const add = (x) => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); size += b.length; }, obj = (n, ...body) => { at[n] = size; add(`${n} 0 obj\n`); body.forEach(add); add("\nendobj\n"); };
  add("%PDF-1.4\n"); const n = jpegs.length;
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>"); obj(2, `<< /Type /Pages /Count ${n} /Kids [${jpegs.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  for (const [i, b] of jpegs.entries()) {
    const im = await createImageBitmap(b), w = 1080, h = Math.round((1080 * im.height) / im.width), k = 3 + i * 3, data = new Uint8Array(await b.arrayBuffer()), draw = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`;
    obj(k, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w} ${h}] /Resources << /XObject << /I ${k + 1} 0 R >> >> /Contents ${k + 2} 0 R >>`);
    obj(k + 1, `<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${data.length} >>\nstream\n`, data, "\nendstream");
    obj(k + 2, `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`);
  }
  const start = size, count = 3 + n * 3; add(`xref\n0 ${count}\n0000000000 65535 f \n`); for (let i = 1; i < count; i++) add(`${String(at[i]).padStart(10, "0")} 00000 n \n`); add(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}
/** Instagram takes 4:5 to 1.91:1 and gives every slide the first one's shape. LinkedIn swipes PDFs, not photos. */
export async function prepare(media, get, pathFor, { networks, swipe }) {
  const files = new Map(), out = media.map(({ ig, ...m }) => ({ ...m })); if (!media.length || !media.every((m) => /\.(jpe?g|png|webp)$/i.test(m.path))) return { media: out, files, pdf: null };
  const blobs = [], ims = []; for (const m of media) { const b = await get(m.path); blobs.push(b); ims.push(await createImageBitmap(b)); }
  const first = ims[0].width / ims[0].height, off = (im, r) => Math.abs(im.width / im.height / r - 1) > 0.01;
  if (networks.includes("instagram")) { const r = Math.min(1.9, Math.max(0.802, first)); for (const [i, im] of ims.entries()) if (off(im, r) && !(ims.length === 1 && first >= 0.8 && first <= 1.91)) { const f = await pad(im, r), path = await pathFor(f, "s.jpg"); files.set(path, f); out[i].ig = path; } }
  let doc = null; if (networks.includes("linkedin") && swipe && ims.length > 1) { const pages = []; for (const [i, im] of ims.entries()) pages.push(off(im, first) || blobs[i].type !== "image/jpeg" ? await pad(im, first) : blobs[i]); const f = await pdf(pages); doc = await pathFor(f, "s.pdf"); files.set(doc, f); }
  return { media: out, files, pdf: doc };
}
/** Finds "Pricing 1, Pricing 2, Pricing 3". */
export function numbered(designs) {
  const sets = new Map(); for (const d of designs) { if (d.slides.length > 1) continue; const m = /^(.*?\D)[\s(]*(\d{1,2})\)?$/.exec(d.name.trim()); if (m) { const k = m[1].trim().toLowerCase(); sets.set(k, [...(sets.get(k) ?? []), { d, n: +m[2], name: m[1].trim() }]); } }
  return [...sets.values()].filter((s) => s.length > 1 && s.length <= 20 && new Set(s.map((x) => x.n)).size === s.length).map((s) => s.sort((a, b) => a.n - b.n));
}
