// Emails when a customer signs: the unit's owner gets only his own amounts (in his language);
// Aviel gets customer price, owner amount and commission. Called by the rv_contracts trigger.
// Secret: GMAIL_APP_PASSWORD. The contract is re-read from the database by id, so only real signed contracts send emails.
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


const OWNER_TXT: Record<Lang, (x: Record<string, string>) => [string, string]> = {
  hu: (x) => [`Aláírt szerződés #${x.ref} – Ozora Camp`, [
    `Aláírt szerződés – foglalás #${x.ref}`, "", `Egység: ${x.unit}`, `Átvétel: ${x.pd} ${x.pt} – ${x.pl}`, `Visszaadás: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`Járatszám: ${x.fl}`] : []), `Napok: ${x.days}`, `Személyek: ${x.ppl}`, "",
    `Bérlő: ${x.name}`, `Második sofőr: ${x.d2}`, "", "A te összegeid:", `Bérleti díj: ${x.days} nap × ${x.oday} € = ${x.orent} €`,
    ...(x.ofixed !== "0" ? [`Fix díjak (takarítás, gáz stb.): ${x.ofixed} €`] : []), ...(x.odel !== "0" ? [`Szállítás: ${x.odel} €`] : []), `Összesen neked: ${x.otot} €`, "",
    ...(x.later !== "0" ? [`Átvételkor a bérlőtől készpénzben: ${x.later} €`] : []), ...(x.fromA ? [x.fromA] : []), ...(x.dep !== "0" ? [`Kaució átvételkor (készpénz, visszajár): ${x.dep} €`] : []), "", "Köszönöm! Aviel – Ozora Camp"].join("\n")],
  en: (x) => [`Signed contract #${x.ref} – Ozora Camp`, [
    `Signed contract – booking #${x.ref}`, "", `Unit: ${x.unit}`, `Pickup / check-in: ${x.pd} ${x.pt} – ${x.pl}`, `Return / check-out: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`Flight: ${x.fl}`] : []), `Days: ${x.days}`, `People: ${x.ppl}`, "",
    `Guest: ${x.name}`, `Second driver: ${x.d2}`, "", "Your amounts:", `Rent: ${x.days} days × €${x.oday} = €${x.orent}`,
    ...(x.ofixed !== "0" ? [`Fixed fees (cleaning etc.): €${x.ofixed}`] : []), ...(x.odel !== "0" ? [`Delivery: €${x.odel}`] : []), `Total for you: €${x.otot}`, "",
    ...(x.later !== "0" ? [`Cash from the guest at pickup / check-in: €${x.later}`] : []), ...(x.fromA ? [x.fromA] : []), ...(x.dep !== "0" ? [`Deposit at pickup (cash, refundable): €${x.dep}`] : []), "", "Thank you! Aviel – Ozora Camp"].join("\n")],
  he: (x) => [`חוזה נחתם #${x.ref} – Ozora Camp`, [
    `חוזה נחתם – הזמנה #${x.ref}`, "", `יחידה: ${x.unit}`, `איסוף / כניסה: ${x.pd} ${x.pt} – ${x.pl}`, `החזרה / יציאה: ${x.rd} ${x.rt} – ${x.rl}`, ...(x.fl ? [`טיסה: ${x.fl}`] : []), `ימים: ${x.days}`, `אנשים: ${x.ppl}`, "",
    `שם הלקוח: ${x.name}`, `נהג נוסף: ${x.d2}`, "", "הסכומים שלך:", `שכירות: ${x.days} ימים × €${x.oday} = €${x.orent}`,
    ...(x.ofixed !== "0" ? [`תשלומים קבועים (ניקיון וכו'): €${x.ofixed}`] : []), ...(x.odel !== "0" ? [`משלוח: €${x.odel}`] : []), `סה"כ לך: €${x.otot}`, "",
    ...(x.later !== "0" ? [`מזומן מהלקוח באיסוף / בכניסה: €${x.later}`] : []), ...(x.fromA ? [x.fromA] : []), ...(x.dep !== "0" ? [`פיקדון באיסוף (מזומן, חוזר): €${x.dep}`] : []), "", "תודה! אביאל – Ozora Camp"].join("\n")],
};
const FROM_A: Record<Lang, (n: number) => string> = {
  hu: (n) => (n >= 0 ? `Az Ozora Camp átutal neked (legkésőbb 7 nappal az átvétel előtt): ${n} €` : `Te utalsz az Ozora Campnek: ${-n} €`),
  en: (n) => (n >= 0 ? `Ozora Camp transfers to you (at the latest 7 days before pickup): €${n}` : `You transfer to Ozora Camp: €${-n}`),
  he: (n) => (n >= 0 ? `Ozora Camp מעבירה לך (עד 7 ימים לפני האיסוף): €${n}` : `אתה מעביר ל-Ozora Camp: €${-n}`),
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let id = "";
  try { id = String((await req.json())?.record?.id ?? ""); } catch { /* bad body */ }
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("bad request", { status: 400 });
  const { data: record, error: cerr } = await db.from("rv_contracts").select("id,ref,booking,signer_name,phone,email,driver2,signed_at").eq("id", id).maybeSingle();
  if (cerr) console.error("contract load failed", cerr);
  if (!record) return new Response("not found", { status: 404 });
  if (Date.now() - Date.parse(record.signed_at) > 15 * 60 * 1000) return new Response("too old", { status: 409 });
  const data = record.booking ?? {};
  const b = data.booking ?? {};
  const days = Number(data.days) || (Math.round((Date.parse(b.rd) - Date.parse(b.pd)) / 86400000) + 1) || 0;   // pickup and return day both count
  const u = await loadUnit(String(b.type ?? ""));
  if (!u) { console.error("unit not found", b.type); return new Response("unit not found", { status: 404 }); }
  const P = prices(u, days, b.pl, b.rl, b.f === "1");
  const ol = u.lang;
  const [oSubj, oText] = OWNER_TXT[ol]({
    ref: record.ref, unit: u.unitName(ol), pd: b.pd, rd: b.rd, pt: b.pt ?? "", rt: b.rt ?? "", fl: b.fl ?? "", pl: PLACE[ol][b.pl] ?? "-", rl: PLACE[ol][b.rl] ?? "-", days: String(days), ppl: String(b.ppl ?? ""),
    name: await first(record.signer_name), d2: record.driver2 ?? "-", oday: String(u.owner.day ?? 0), orent: String(P.oRent), ofixed: String(P.oFixed), odel: String(P.oDel),
    otot: String(P.oTot), later: String(P.later), fromA: P.fromAviel === 0 ? "" : FROM_A[ol](P.fromAviel), dep: String(P.deposit),
  });
  const en = [
    `Signed contract #${record.ref}`, "", `Unit: ${u.unitName("en")} (${u.unit.slug}) – owner: ${u.prov.name}`,
    `Pickup: ${b.pd} ${b.pt ?? ""} at ${PLACE.en[b.pl] ?? "-"}`, `Return: ${b.rd} ${b.rt ?? ""} at ${PLACE.en[b.rl] ?? "-"}`, ...(b.fl ? [`Flight: ${b.fl}`] : []), `Days: ${days}`, `People: ${b.ppl ?? ""}`, "",
    `Customer: ${record.signer_name}`, `Phone: ${record.phone}`, `Email: ${record.email ?? "-"}`, `Second driver: ${record.driver2 ?? "-"}`, "",
    "CUSTOMER", `Total price: EUR ${P.tot}`, `Paid to you at booking: EUR ${P.now}`, "",
    "OWNER", `Owner total: EUR ${P.oTot} (rent ${P.oRent} + fixed ${P.oFixed} + delivery ${P.oDel})`,
    P.fromAviel === 0 ? "No transfers between you and the owner." : P.fromAviel > 0 ? `You transfer to owner: EUR ${P.fromAviel}` : `Owner transfers to you: EUR ${-P.fromAviel}`, "",
    `YOUR COMMISSION: EUR ${P.commission}`, "", "The owner's email shows only his own amounts.",
  ].join("\n");
  const test = isTest(record.signer_name);
  try {
    await send(test ? AVIEL : u.prov.email, (test ? "[TEST → owner] " : "") + oSubj, oText);
    await send(AVIEL, `Signed contract #${record.ref}: ${record.signer_name} – commission EUR ${P.commission}`, en);
  } catch (e) {
    console.error("mail failed", e);
    return new Response("mail failed", { status: 500 });
  }
  return new Response("ok");
});
