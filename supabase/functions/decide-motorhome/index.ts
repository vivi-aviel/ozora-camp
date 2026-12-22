// Owner's decision page (rv-decide.html) backend.
// action "get": request summary in the owner's language. action "decide": approve/decline with an optional note.
// The owner's answer goes ONLY to Aviel (status owner_ok / owner_no). Aviel then sends the contract or "not available" from the admin (action "send").
// Deploy with "Verify JWT" OFF.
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


// Optional automatic translation of the owner's guest note to English (DeepL; secret DEEPL_API_KEY).
async function toEnglish(text: string): Promise<string | null> {
  const raw = Deno.env.get("DEEPL_API_KEY") ?? "";
  // Accept the secret even if more than the key was pasted (e.g. a whole example command).
  const key = (raw.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(:fx)?/i) ?? [raw.trim()])[0];
  if (!key || !text) return null;
  const host = key.endsWith(":fx") ? "https://api-free.deepl.com" : "https://api.deepl.com";
  try {
    const r = await fetch(`${host}/v2/translate`, {
      method: "POST",
      headers: { "Authorization": `DeepL-Auth-Key ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: [text], target_lang: "EN-GB" }),
    });
    if (!r.ok) { console.error("translate failed", r.status, await r.text()); return null; }
    const j = await r.json();
    const t = j?.translations?.[0];
    if (!t?.text || t.detected_source_language === "EN") return null;   // already English
    return String(t.text);
  } catch (e) { console.error("translate error", String(e).slice(0, 120)); return null; }
}

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// Sends the result to the guest: contract link (approve) or "not available" (decline). Only Aviel triggers this from the admin.
async function sendToGuest(row: any, approve: boolean, minDays = 0) {
  const r = row.data ?? {};
  const guestNote = String(row.owner_note ?? "").split("\n").find((l: string) => l.startsWith("GUEST: "))?.slice(7) ?? "";
  const q = new URLSearchParams({ r: row.ref, t: r.type, pd: r.pd, rd: r.rd, pl: r.pl, rl: r.rl, n: String(r.ppl), nm: r.name });
  if (Number(r.days) > 0) q.set("dn", String(r.days));
  if (r.pt) q.set("pt", r.pt); if (r.rt) q.set("rtm", r.rt); if (r.fl) q.set("fl", r.fl);
  if (r.full) q.set("f", "1");
  const link = `${SITE}/rv-contract.html?${q}`;
  const he = r.lang === "he";
  let subject: string, content: string;
  if (approve) {
    subject = he ? `ההזמנה אושרה – חתימה על ההסכמים (#${row.ref})` : `Your booking is available – please sign (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `הבקשה שלך אושרה: ${r.pd} עד ${r.rd}.`, "", "השלב הבא: לקרוא ולחתום על שני ההסכמים בקישור הזה:", link, "", "אחרי החתימה נשלח לך את פרטי התשלום. ההזמנה משוריינת רק אחרי שהתשלום מתקבל.", ...(guestNote ? ["", "הערה מבעל היחידה:", guestNote] : []), "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Your request was approved: ${r.pd} to ${r.rd}.`, "", "Next step: read and sign both agreements here:", link, "", "After signing we will send you the payment details. The booking is reserved only once payment is received.", ...(guestNote ? ["", "Note from the owner:", guestNote] : []), "", "Ozora Camp"].join("\n");
  } else if (minDays) {
    subject = he ? `מינימום ${minDays} ימים להשכרה (#${row.ref})` : `Minimum rental is ${minDays} days (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `תודה על הבקשה (${r.pd} עד ${r.rd}).`, `מינימום ההשכרה של הקרוואן הוא ${minDays} ימים, ולכן לא נוכל לאשר בקשה ל-${r.days} ימים.`, "", `אם מתאים לך, אפשר לשלוח בקשה חדשה ל-${minDays} ימים לפחות באתר:`, `${SITE}/motorhomes.html`, "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Thank you for your request (${r.pd} to ${r.rd}).`, `The minimum rental for the motorhome is ${minDays} days, so we cannot approve a request for ${r.days} days.`, "", `If it suits you, you can send a new request for at least ${minDays} days on our website:`, `${SITE}/motorhomes.html`, "", "Ozora Camp"].join("\n");
  } else {
    subject = he ? `לא פנוי בתאריכים שביקשת (#${row.ref})` : `Not available for your dates (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `לצערנו זה לא פנוי בתאריכים ${r.pd} עד ${r.rd}.`, "אפשר לשלוח בקשה לתאריכים אחרים או ליחידה אחרת באתר:", `${SITE}/`, "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Unfortunately it is not available from ${r.pd} to ${r.rd}.`, "You can send a request for other dates or another unit on our website:", `${SITE}/`, "", "Ozora Camp"].join("\n");
  }
  await send(r.email, subject, content);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const id = String(b.id ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: "bad" }, 400);

  // ---- Aviel (admin, signed in) sends the result to the guest ----
  if (b.action === "send") {
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: ud } = await db.auth.getUser(jwt);
    const uid = ud?.user?.id;
    const { data: adm } = uid ? await db.from("admins").select("user_id").eq("user_id", uid).maybeSingle() : { data: null };
    if (!adm) return json({ error: "forbidden" }, 403);
    const { data: row } = await db.from("rv_requests").select("*").eq("id", id).maybeSingle();
    if (!row) return json({ error: "notfound" }, 404);
    if (!["new", "owner_ok", "owner_no"].includes(row.status)) return json({ error: "done", status: row.status }, 409);
    const approve = b.decision === "approve";
    let minDays = 0;
    if (b.decision === "short") { const u = await loadUnit(row.data?.type ?? ""); minDays = Number(u?.unit.price?.min_days) || 7; }
    try { await sendToGuest(row, approve, minDays); } catch (e) { console.error("mail failed", e); return json({ error: "mail" }, 500); }
    const status = approve ? "approved" : "declined";
    await db.from("rv_requests").update({ status, decided_at: new Date().toISOString() }).eq("id", id);
    return json({ ok: true, status });
  }

  // ---- owner page (link with token) ----
  const token = String(b.k ?? "");
  if (token.length < 20) return json({ error: "bad" }, 400);
  const { data: row, error: rerr } = await db.from("rv_requests").select("*").eq("id", id).single();
  if (rerr) console.error("load failed", rerr);
  if (!row || row.token !== token) return json({ error: "notfound" }, 404);
  const r = row.data;
  const u = await loadUnit(r.type);
  const ol: Lang = u?.lang ?? "en";
  const ownerStatus = row.status === "owner_ok" || row.status === "approved" ? "approved" : row.status === "owner_no" || row.status === "declined" ? "declined" : row.status;
  const summary = { ref: row.ref, status: ownerStatus, lang: ol, unit: u ? u.unitName(ol) : r.type, pd: r.pd, rd: r.rd,
    pl: PLACE[ol][r.pl] ?? "", rl: PLACE[ol][r.rl] ?? "", ppl: r.ppl, days: r.days, name: await first(r.name), pt: r.pt ?? "", rt: r.rt ?? "", fl: r.fl ?? "" } as Record<string, unknown>;
  if (b.action === "get") {
    // the owner's own amount + the guest's note in his language. Never the guest price.
    if (u) { const P = prices(u, Number(r.days) || 0, r.pl, r.rl, true);
      Object.assign(summary, { oDay: Number(u.owner.day) || 0, oRent: P.oRent, oFixed: P.oFixed, oDel: P.oDel, oTot: P.oTot, dep: P.deposit }); }
    if (r.note) summary.note = (await tr(String(r.note), ol)) ?? String(r.note);
    return json(summary);
  }
  if (b.action !== "decide") return json({ error: "bad" }, 400);
  if (row.status !== "new") return json({ error: "done", status: ownerStatus }, 409);

  const approve = b.decision === "approve";
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";            // private, only to Aviel
  const guestNoteOrig = typeof b.guest_note === "string" ? b.guest_note.trim().slice(0, 1000) : ""; // what the owner wrote
  const translated = await toEnglish(guestNoteOrig);
  const guestNote = translated ?? guestNoteOrig;                                                       // what the guest will get (English)
  const status = approve ? "owner_ok" : "owner_no";      // nothing goes to the guest until Aviel sends it from the admin
  const ownerNote = [guestNote && `GUEST: ${guestNote}`, translated && `ORIGINAL: ${guestNoteOrig}`, note && `PRIVATE: ${note}`].filter(Boolean).join("\n") || null;
  await db.from("rv_requests").update({ status, owner_note: ownerNote, decided_at: new Date().toISOString() }).eq("id", id);

  const copy = [`Owner ${approve ? "APPROVED" : "DECLINED"} request #${row.ref} (${r.name}, ${r.pd} to ${r.rd}, ${r.days} days)`, `Unit: ${u ? u.unitName("en") : r.type} – owner: ${u?.prov.name ?? "?"}`,
    `Note for the guest: ${guestNote || "-"}`, ...(translated ? [`Owner wrote (original): ${guestNoteOrig}`] : []), `Private note to you: ${note || "-"}`, "",
    "NOTHING WAS SENT TO THE GUEST YET.", `Open the admin to send the ${approve ? "contract" : "\"not available\" email"}: ${SITE}/admin/#requests`].join("\n");
  try { await send(AVIEL, `Owner ${approve ? "approved" : "declined"} #${row.ref} ${r.name} – your decision`, copy); }
  catch (e) { console.error("mail to Aviel failed", e); }
  return json({ ok: true, status: approve ? "approved" : "declined" });
});
