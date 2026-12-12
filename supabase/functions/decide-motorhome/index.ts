// Owner's decision page (rv-decide.html) backend.
// action "get": request summary in the owner's language. action "decide": approve/decline with an optional note.
// Approve: the customer gets the contract link. Decline: the customer is told. The owner's note goes only to Aviel.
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
  const tot = rent + (Number(p.clean) || 0) + (Number(p.gas) || 0) + del;
  const o = u.owner, olegs = o.legs ?? null;
  const oRent = days * (Number(o.day) || 0), oFixed = Number(o.fixed) || 0;
  const oDel = olegs ? (Number(olegs[pl]) || 0) + (Number(olegs[rl]) || 0) : 0;
  const oTot = oRent + oFixed + oDel;
  // Advance to Ozora Camp = agent's share; cash at pickup = exactly the owner's price (owner never learns the guest price).
  const now = full ? tot : Math.max(0, Math.min(tot, tot - oTot)), later = tot - now;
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const id = String(b.id ?? ""), token = String(b.k ?? "");
  if (!/^[0-9a-f-]{36}$/.test(id) || token.length < 20) return json({ error: "bad" }, 400);
  const { data: row, error: rerr } = await db.from("rv_requests").select("*").eq("id", id).single();
  if (rerr) console.error("load failed", rerr);
  if (!row || row.token !== token) return json({ error: "notfound" }, 404);
  const r = row.data;
  const u = await loadUnit(r.type);
  const ol: Lang = u?.lang ?? "en";
  const summary = { ref: row.ref, status: row.status, lang: ol, unit: u ? u.unitName(ol) : r.type, pd: r.pd, rd: r.rd,
    pl: PLACE[ol][r.pl] ?? "", rl: PLACE[ol][r.rl] ?? "", ppl: r.ppl, days: r.days, name: r.name };
  if (b.action === "get") return json(summary);
  if (b.action !== "decide") return json({ error: "bad" }, 400);
  if (row.status !== "new") return json({ error: "done", status: row.status }, 409);

  const approve = b.decision === "approve";
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";            // private, only to Aviel
  const guestNoteOrig = typeof b.guest_note === "string" ? b.guest_note.trim().slice(0, 1000) : ""; // what the owner wrote
  const translated = await toEnglish(guestNoteOrig);
  const guestNote = translated ?? guestNoteOrig;                                                       // what the guest gets (English)
  const status = approve ? "approved" : "declined";
  await db.from("rv_requests").update({ status, owner_note: [guestNote && `GUEST: ${guestNote}`, translated && `ORIGINAL: ${guestNoteOrig}`, note && `PRIVATE: ${note}`].filter(Boolean).join("\n") || null, decided_at: new Date().toISOString() }).eq("id", id);

  const q = new URLSearchParams({ r: row.ref, t: r.type, pd: r.pd, rd: r.rd, pl: r.pl, rl: r.rl, n: String(r.ppl), nm: r.name });
  if (r.full) q.set("f", "1");
  const link = `${SITE}/rv-contract.html?${q}`;
  const he = r.lang === "he";
  let subject: string, content: string;
  if (approve) {
    subject = he ? `ההזמנה אושרה – חתימה על ההסכמים (#${row.ref})` : `Your booking is available – please sign (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `הבקשה שלך אושרה: ${r.pd} עד ${r.rd}.`, "", "השלב הבא: לקרוא ולחתום על שני ההסכמים בקישור הזה:", link, "", "אחרי החתימה נשלח לך את פרטי התשלום. ההזמנה משוריינת רק אחרי שהתשלום מתקבל.", ...(guestNote ? ["", "הערה מבעל היחידה:", guestNote] : []), "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Your request was approved: ${r.pd} to ${r.rd}.`, "", "Next step: read and sign both agreements here:", link, "", "After signing we will send you the payment details. The booking is reserved only once payment is received.", ...(guestNote ? ["", "Note from the owner:", guestNote] : []), "", "Ozora Camp"].join("\n");
  } else {
    subject = he ? `לא פנוי בתאריכים שביקשת (#${row.ref})` : `Not available for your dates (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `לצערנו זה לא פנוי בתאריכים ${r.pd} עד ${r.rd}.`, "אפשר לשלוח בקשה לתאריכים אחרים או ליחידה אחרת באתר:", `${SITE}/`, "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Unfortunately it is not available from ${r.pd} to ${r.rd}.`, "You can send a request for other dates or another unit on our website:", `${SITE}/`, "", "Ozora Camp"].join("\n");
  }
  const copy = [`Owner ${approve ? "APPROVED" : "DECLINED"} request #${row.ref} (${r.name}, ${r.pd} to ${r.rd})`, `Unit: ${u ? u.unitName("en") : r.type} – owner: ${u?.prov.name ?? "?"}`,
    `Note to guest (sent): ${guestNote || "-"}`, ...(translated ? [`Owner wrote (original): ${guestNoteOrig}`] : []), `Private note to you: ${note || "-"}`, "", approve ? `Contract link sent to ${r.email}:\n${link}` : `Customer ${r.email} was told it is not available.`].join("\n");
  try {
    await send(r.email, subject, content);
    await send(AVIEL, `Owner ${status}: #${row.ref} ${r.name}`, copy);
  } catch (e) {
    console.error("mail failed", e);
    await db.from("rv_requests").update({ status: "new", decided_at: null }).eq("id", id);
    return json({ error: "mail" }, 500);
  }
  return json({ ok: true, status });
});
