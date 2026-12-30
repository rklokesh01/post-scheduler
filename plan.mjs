/* Dates, posting slots and bulk order. No page code here, so it can be tested by itself. */
/** Turns a wall-clock time in any zone into a UTC time, daylight saving included. */
export function zoned(date, time, tz) {
  const want = Date.parse(`${date}T${time}:00Z`); let t = want;
  for (let i = 0; i < 2; i++) { const p = parts(t, tz); t += want - Date.parse(`${p.date}T${p.time}:00Z`); }
  return t;
}
export function parts(t, tz) { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(t).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }; }
/** "14:30" becomes "2:30 PM". */
export const ampm = (time) => { const [h, m] = time.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
export const addDays = (date, n) => new Date(Date.parse(date + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const weekday = (date) => new Date(date + "T12:00:00Z").getUTCDay();
/** Every slot on a day, in the chosen time zone. */
export const slotsOn = (date, s) => (s.days.includes(weekday(date)) ? [...s.times].sort().map((time) => ({ time, at: zoned(date, time, s.tz) })) : []);
export function openSlots(count, taken, s, from = Date.now() + 10 * 60e3) {
  const out = [], used = taken.map(Number); if (!s.days.length || !s.times.length) return out;
  for (let d = parts(from, s.tz).date, i = 0; out.length < count && i < 800; i++, d = addDays(d, 1)) for (const x of slotsOn(d, s)) if (x.at >= from && !used.some((u) => Math.abs(u - x.at) < 20 * 60e3) && out.length < count) out.push(x.at);
  return out;
}
/** First every design once, then every design again with its next caption, so the same image never comes back soon. */
export function mix(designs) { const out = []; for (let k = 0; ; k++) { const row = designs.filter((d) => d.posts[k]).map((d) => ({ design: d, ...d.posts[k] })); if (!row.length) return out; out.push(...row); } }
export function readAnswer(text, designs) {
  let list; try { list = JSON.parse((text.match(/\[[\s\S]*\]/) ?? [""])[0]); } catch { throw new Error("That is not the list Claude was asked for. Copy the whole answer."); }
  let n = 0; for (const x of list) { const d = designs.find((y) => y.id === x?.id); if (!d || !Array.isArray(x.posts)) continue; d.posts = x.posts.filter((p) => typeof p?.text === "string" && p.text.trim()).map((p) => ({ text: p.text.trim(), x: typeof p.x === "string" && p.x.trim() ? p.x.trim() : "" })); n += d.posts.length; }
  return n;
}
