// Website booking request (motorhomes now, apartments later): saves it, emails the unit's owner
// in the owner's language (no customer prices) and Aviel (everything). Deploy with "Verify JWT" OFF.
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "jsr:@supabase/supabase-js@2";

// ---- shared block (same in request-motorhome, decide-motorhome, notify-contract) ----
function serverKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const k = keys.default ?? Object.values(keys)[0];
    if (typeof k === "string" && k) return k;
  } catch { /* fall back */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), { auth: { persistSession: false } });
const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const AVIEL = "avielabulafia@gmail.com";
const SITE = "https://vivi-aviel.github.io/ozora-camp";
const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
const send = (to: string, subject: string, text: string) => mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to, subject, text });
type Lang = "hu" | "en" | "he";
const PLACE: Record<Lang, Record<string, string>> = {
  hu: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapesti repülőtér" },
  en: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" },
  he: { camp: "המתחם של Ozora Camp (סימונטורניה)", bud: "בודפשט", air: "שדה התעופה של בודפשט" },
};
// Guest note → owner's language (DeepL, secret DEEPL_API_KEY). null = no key / same language / error.
async function tr(text: string, to: Lang): Promise<string | null> {
  const raw = Deno.env.get("DEEPL_API_KEY") ?? "";
  const key = (raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:fx)?/i) ?? [raw.trim()])[0];
  if (!key || !text) return null;
  try {
    const r = await fetch(`${key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com"}/v2/translate`, {
      method: "POST", headers: { "Authorization": `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: [text], target_lang: to === "en" ? "EN-GB" : to.toUpperCase() }) });
    if (!r.ok) return null;
    const t = (await r.json())?.translations?.[0];
    return t?.text && String(t.detected_source_language).toLowerCase() !== to ? String(t.text) : null;
  } catch { return null; }
}
// Owners read Latin letters only: Hebrew names are written in English letters (נאור → Naor).
// First DeepL (secret DEEPL_API_KEY, same as decide-motorhome), else a simple letter-by-letter fallback.
const HEB: Record<string, string> = { "ג": "g", "ד": "d", "ה": "h", "ז": "z", "ח": "ch", "ט": "t", "ך": "ch", "ל": "l", "מ": "m", "ם": "m",
  "נ": "n", "ן": "n", "ס": "s", "ף": "f", "צ": "tz", "ץ": "tz", "ק": "k", "ר": "r", "ש": "sh", "ת": "t" };
function heLatin(w: string): string {
  const c = [...w.replace(/[\u0591-\u05C7'"׳״]/g, "")];
  const V = new Set(["א", "ע", "ו", "י"]);
  let o = "";
  c.forEach((ch, i) => {
    const st = i === 0, nx = c[i + 1], pv = c[i - 1], last = i === c.length - 1;
    let x = "";
    if (ch === "ו") x = st ? "v" : nx === "ו" ? "" : pv === "ו" ? "v" : "o";
    else if (ch === "י") x = st ? "y" : nx === "י" ? "" : "i";
    else if (ch === "א" || ch === "ע") x = (st && (nx === "ו" || nx === "י")) ? "" : pv === "י" && !last ? "e" : pv && V.has(pv) ? "" : "a";
    else if (ch === "ה" && last) x = "a";
    else if (ch === "ב") x = st ? "b" : "v";
    else if (ch === "כ") x = st ? "k" : "ch";
    else if (ch === "פ") x = st ? "p" : "f";
    else x = HEB[ch] ?? ch;
    // two consonants in a row: Hebrew leaves out the vowel – add an "a" (דנה → Dana)
    if (o && x && !/[aeiouy]$/.test(o) && /^[^aeiouy]/.test(x) && !V.has(ch) && !(ch === "ה" && last) && pv && !V.has(pv)) o += "a";
    o += x;
  });
  return o.charAt(0).toUpperCase() + o.slice(1);
}
async function first(n: unknown): Promise<string> {
  const w = String(n ?? "").trim().split(/\s+/)[0] ?? "";
  if (!/[\u0590-\u05FF]/.test(w)) return w;
  const raw = Deno.env.get("DEEPL_API_KEY") ?? "";
  const key = (raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:fx)?/i) ?? [raw.trim()])[0];
  if (key) {
    try {
      const r = await fetch(`${key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com"}/v2/translate`, {
        method: "POST", headers: { "Authorization": `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text: [w], source_lang: "HE", target_lang: "EN-GB", context: "This is a person's first name." }) });
      const t = r.ok ? String((await r.json())?.translations?.[0]?.text ?? "").trim() : "";
      if (t && /^[A-Za-z][A-Za-z' -]{0,30}$/.test(t)) return t;
    } catch (e) { console.error("name translate failed", String(e).slice(0, 100)); }
  }
  return heLatin(w);
}
async function loadUnit(slug: string) {
  if (!/^[a-z0-9-]{1,40}$/.test(slug)) return null;
  const { data: unit, error } = await db.from("rentals").select("*").eq("slug", slug).maybeSingle();
  if (error) console.error("unit load failed", error);
  if (!unit) return null;
  const { data: cost } = await db.from("rental_costs").select("owner_price").eq("slug", slug).maybeSingle();
  const { data: prov } = await db.from("providers").select("*").eq("id", unit.provider_id).maybeSingle();
  if (!prov) return null;
  const lang: Lang = ["hu", "en", "he"].includes(prov.lang) ? prov.lang : "en";
  const unitName = (l: Lang) => (l === "hu" ? unit.name_hu || unit.name_en : l === "he" ? unit.name_he : unit.name_en);
  return { unit, owner: (cost?.owner_price ?? {}) as Record<string, any>, prov, lang, unitName };
}
// Customer price (public) and owner price (private) for a stay.
function prices(u: { unit: any; owner: Record<string, any> }, days: number, pl: string, rl: string, full: boolean) {
  const p = u.unit.price ?? {}, legs = p.legs ?? null;
  const rent = days * (Number(p.day) || 0);
  const del = legs ? (Number(legs[pl]) || 0) + (Number(legs[rl]) || 0) : 0;
  const tot = rent + (Number(p.clean) || 0) + (Number(p.gas) || 0) + (Number(p.fee) || 0) + del;
  const o = u.owner, olegs = o.legs ?? null;
  const oRent = days * (Number(o.day) || 0), oFixed = Number(o.fixed) || 0;
  const oDel = olegs ? (Number(olegs[pl]) || 0) + (Number(olegs[rl]) || 0) : 0;
  const oTot = oRent + oFixed + oDel;
  // The guest pays everything upfront to Ozora Camp; Aviel transfers the owner price (owner never learns the guest price).
  void full; const now = tot, later = 0;
  return { rent, del, tot, now, later, deposit: Number(p.deposit) || 0, oRent, oFixed, oDel, oTot, fromAviel: oTot - later, commission: tot - oTot };
}
const isTest = (name: unknown) => String(name ?? "").trim().toUpperCase().startsWith("TEST");
// ---- end shared block ----

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const rnd = (n: number, abc: string) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join("");
const ISO = /^\d{4}-\d{2}-\d{2}$/;

const OWNER_TXT: Record<Lang, (x: Record<string, string>) => [string, string]> = {
  hu: (x) => [`Foglalási kérés #${x.ref}: ${x.pd} – ${x.rd}`, [
    `Új foglalási kérés (#${x.ref})`, "", `Egység: ${x.unit}`, `Átvétel: ${x.pd} ${x.pt} – ${x.pl}`, `Visszaadás: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`Járatszám: ${x.fl}`] : []),
    `Napok: ${x.days}`, `Személyek: ${x.ppl}`, "", `Bérlő: ${x.name}`, ...(x.note ? [`Megjegyzés a bérlőtől: ${x.note}`] : []), "",
    "A TE DÍJAD (ennyit kapsz):", `Bérleti díj: ${x.days} nap × €${x.oDay} = €${x.oRent}`, ...(x.oFixed !== "0" ? [`Fix díj: €${x.oFixed}`] : []), ...(x.oDel !== "0" ? [`Átadás / visszavétel: €${x.oDel}`] : []), `Összesen: €${x.oTot}`,
    ...(x.dep !== "0" ? [`Kaució (a bérlő készpénzben fizeti neked átvételkor, visszaadáskor visszajár): €${x.dep}`] : []), "",
    "Kérlek, jelezd, hogy szabad-e ezekre a napokra:", x.link, "",
    "(Ezen a linken jóváhagyhatod vagy elutasíthatod a kérést, és megjegyzést is írhatsz.)", "", "Köszönöm! Aviel – Ozora Camp"].join("\n")],
  en: (x) => [`Booking request #${x.ref}: ${x.pd} – ${x.rd}`, [
    `New booking request (#${x.ref})`, "", `Unit: ${x.unit}`, `Pickup / check-in: ${x.pd} ${x.pt} – ${x.pl}`, `Return / check-out: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`Flight: ${x.fl}`] : []),
    `Days: ${x.days}`, `People: ${x.ppl}`, "", `Guest: ${x.name}`, ...(x.note ? [`Guest's note: ${x.note}`] : []), "",
    "YOUR AMOUNT (what you receive):", `Rent: ${x.days} days × €${x.oDay} = €${x.oRent}`, ...(x.oFixed !== "0" ? [`Fixed fee: €${x.oFixed}`] : []), ...(x.oDel !== "0" ? [`Delivery / collection: €${x.oDel}`] : []), `Total: €${x.oTot}`,
    ...(x.dep !== "0" ? [`Deposit (the guest pays it to you in cash at pickup, returned at return): €${x.dep}`] : []), "",
    "Please let us know if it is available for these dates:", x.link, "",
    "(On this page you can approve or decline and add a note.)", "", "Thank you! Aviel – Ozora Camp"].join("\n")],
  he: (x) => [`בקשת הזמנה #${x.ref}: ${x.pd} – ${x.rd}`, [
    `בקשת הזמנה חדשה (#${x.ref})`, "", `יחידה: ${x.unit}`, `איסוף / כניסה: ${x.pd} ${x.pt} – ${x.pl}`, `החזרה / יציאה: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`טיסה: ${x.fl}`] : []),
    `ימים: ${x.days}`, `אנשים: ${x.ppl}`, "", `שם הלקוח: ${x.name}`, ...(x.note ? [`הערת הלקוח: ${x.note}`] : []), "",
    "הסכום שלך (מה שאתה מקבל):", `שכירות: ${x.days} ימים × €${x.oDay} = €${x.oRent}`, ...(x.oFixed !== "0" ? [`תשלום קבוע: €${x.oFixed}`] : []), ...(x.oDel !== "0" ? [`מסירה / איסוף: €${x.oDel}`] : []), `סה״כ: €${x.oTot}`,
    ...(x.dep !== "0" ? [`פיקדון (הלקוח משלם לך במזומן באיסוף, חוזר בהחזרה): €${x.dep}`] : []), "",
    "נא לאשר אם היחידה פנויה בתאריכים האלה:", x.link, "",
    "(בדף הזה אפשר לאשר או לדחות ולהוסיף הערה.)", "", "תודה! אביאל – Ozora Camp"].join("\n")],
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: CORS });
  let d: Record<string, unknown>;
  try { d = await req.json(); } catch { return new Response("bad request", { status: 400, headers: CORS }); }

  const r = {
    type: str(d.type, 40), ppl: Number(d.ppl) || 0, pl: str(d.pl, 10), rl: str(d.rl, 10), pd: str(d.pd, 20), rd: str(d.rd, 20), full: true,
    name: str(d.name, 120), phone: str(d.phone, 40), email: str(d.email, 120), note: str(d.note, 1000), lang: d.lang === "he" ? "he" : "en",
    pt: str(d.pt, 5), rt: str(d.rt, 5), fl: str(d.fl, 40),   // pickup / return time (08:00–20:00), flight number (airport only)
    days: 0, tot: 0, now: 0, later: 0,
  };
  const u = await loadUnit(r.type);
  const days = ISO.test(r.pd) && ISO.test(r.rd) ? Math.round((Date.parse(r.rd) - Date.parse(r.pd)) / 86400000) + 1 : 0; // pickup and return day both count
  const legs = u?.unit.price?.legs;
  if (!u || !u.unit.active || !r.name || !r.phone || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email) || days < 1 || days > 60 ||
      r.ppl < 1 || r.ppl > (u.unit.capacity || 1) || (legs && (legs[r.pl] == null || legs[r.rl] == null))) {
    console.error("bad request", JSON.stringify({ type: r.type, days, ppl: r.ppl, pl: r.pl, rl: r.rl, unit: !!u }));
    return new Response("missing fields", { status: 400, headers: CORS });
  }
  const okT = (x: string) => /^([01]\d|20):[0-5]\d$/.test(x) && x >= "08:00" && x <= "20:00";
  if (!okT(r.pt) || !okT(r.rt)) return new Response("missing fields", { status: 400, headers: CORS });
  if (r.pl !== "air" && r.rl !== "air") r.fl = "";
  const minDays = Number(u.unit.price?.min_days) || 0;
  if (minDays && days < minDays) return new Response("min_days", { status: 400, headers: CORS });
  const { data: busy } = await db.rpc("rv_busy", { p_slug: r.type });
  if (Array.isArray(busy) && busy.some((x: any) => r.pd < x.rd && r.rd > x.pd)) return new Response("busy", { status: 409, headers: CORS });
  const P = prices(u, days, r.pl, r.rl, r.full);   // computed here, not trusted from the browser
  Object.assign(r, { days, tot: P.tot, now: P.now, later: P.later });

  const ref = rnd(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
  const token = rnd(32, "abcdefghijklmnopqrstuvwxyz0123456789");
  const { data: row, error } = await db.from("rv_requests").insert({ ref, token, data: r }).select("id").single();
  if (error || !row) { console.error("save failed", error); return new Response("save failed", { status: 500, headers: CORS }); }
  const link = `${SITE}/rv-decide.html?id=${row.id}&k=${token}`;

  const test = isTest(r.name);
  const noteO = r.note ? `${(await tr(r.note, u.lang)) ?? r.note}` : "";
  const [oSubj, oText] = OWNER_TXT[u.lang]({ ref, unit: u.unitName(u.lang), pd: r.pd, rd: r.rd, pl: PLACE[u.lang][r.pl] ?? "-", rl: PLACE[u.lang][r.rl] ?? "-", days: String(days), ppl: String(r.ppl), name: await first(r.name), link, pt: r.pt, rt: r.rt, fl: r.fl,
    note: noteO, oDay: String(Number(u.owner.day) || 0), oRent: String(P.oRent), oFixed: String(P.oFixed), oDel: String(P.oDel), oTot: String(P.oTot), dep: String(P.deposit) });
  const en = [
    `New request #${ref}`, "", `Unit: ${u.unitName("en")} (${u.unit.slug}) – owner: ${u.prov.name}`,
    `Pickup: ${r.pd} ${r.pt} at ${PLACE.en[r.pl] ?? "-"}`, `Return: ${r.rd} ${r.rt} at ${PLACE.en[r.rl] ?? "-"}`, ...(r.fl ? [`Flight: ${r.fl}`] : []), `Days: ${days}`, `People: ${r.ppl}`, "",
    `Name: ${r.name}`, `Phone: ${r.phone}`, `Email: ${r.email}`, `Notes: ${r.note || "-"}`, `Language: ${r.lang}`, "",
    "CUSTOMER", `Total: EUR ${P.tot}`, `Payment: full amount upfront (transfer the owner price to the owner)`, `Paid to you at booking: EUR ${P.now}`, "",
    "OWNER", `Owner total: EUR ${P.oTot}`, P.fromAviel === 0 ? "No transfers between you and the owner." : P.fromAviel > 0 ? `You transfer to owner: EUR ${P.fromAviel}` : `Owner transfers to you: EUR ${-P.fromAviel}`, "",
    `YOUR COMMISSION: EUR ${P.commission}`, "", `Owner decision page: ${link}`,
  ].join("\n");
  try {
    await send(test ? AVIEL : u.prov.email, (test ? "[TEST → owner] " : "") + oSubj, oText);
    await send(AVIEL, `Request #${ref}: ${r.name} (${r.pd} to ${r.rd}) – commission EUR ${P.commission}`, en);
  } catch (e) {
    console.error("send failed", e);
    return new Response("send failed", { status: 500, headers: CORS });
  }
  return new Response("ok", { headers: CORS });
});
