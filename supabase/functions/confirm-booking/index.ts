// Confirmation email to the customer once paid:
//  - motorhome: when the admin marks the payment as received (rv_contracts.paid_at set)
//  - camp room/caravan: when a website request is confirmed (bookings.status = confirmed) and has an email
// Called by database triggers with {kind, id}. The row is re-read; each email is sent once (confirm_sent_at).
// Secret: GMAIL_APP_PASSWORD. Deploy with "Verify JWT" OFF.
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "jsr:@supabase/supabase-js@2";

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
const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: Deno.env.get("GMAIL_APP_PASSWORD") ?? "" } });
const AVIEL = "avielabulafia@gmail.com";
const WA = "+972 52-682-1668";
const MAP = "https://maps.google.com/?q=46.758056,18.546444";
const d = (s: string) => (s || "").slice(8, 10) + "." + (s || "").slice(5, 7) + "." + (s || "").slice(0, 4);
const nights = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const PLACE: Record<string, Record<string, string>> = {
  he: { camp: "המתחם של Ozora Camp (סימונטורניה)", bud: "בודפשט", air: "שדה התעופה של בודפשט" },
  en: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" },
};
const TYPE: Record<string, Record<string, string>> = {
  he: { room2: "חדר ל-2", room3: "חדר ל-3", caravan: "קרוואן במתחם" },
  en: { room2: "Room for 2", room3: "Room for 3", caravan: "Caravan at the camp" },
};

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let kind = "", id = "";
  try { const b = await req.json(); kind = String(b.kind ?? ""); id = String(b.id ?? ""); } catch { /* bad */ }
  if (!id) return new Response("bad request", { status: 400 });

  let to = "", subject = "", text = "", mark: (() => Promise<unknown>) | null = null, copy = "";

  if (kind === "rv") {
    const { data: c } = await db.from("rv_contracts").select("*").eq("id", id).maybeSingle();
    if (!c || !c.paid_at || c.confirm_sent_at) return new Response("skip");
    if (!c.email) {   // fall back to the email from the website request
      const { data: rq } = await db.from("rv_requests").select("data").eq("ref", c.ref).maybeSingle();
      c.email = rq?.data?.email ?? null;
    }
    if (!c.email) return new Response("no email");
    const bk = c.booking?.booking ?? {}, pr = c.booking?.price ?? {}, he = (c.booking?.lang ?? "en") === "he";
    const { data: u } = await db.from("rentals").select("name_he,name_en,price").eq("slug", bk.type).maybeSingle();
    const unit = (he ? u?.name_he : u?.name_en) ?? bk.type, dep = Number(u?.price?.deposit) || 0, L = he ? PLACE.he : PLACE.en;
    to = c.email;
    subject = he ? `ההזמנה אושרה – ${unit} (#${c.ref})` : `Booking confirmed – ${unit} (#${c.ref})`;
    text = (he ? [
      `שלום ${c.signer_name},`, "", "קיבלנו את התשלום, וההזמנה שלך סגורה. תודה!", "",
      `קרוואן: ${unit}`, `איסוף: ${d(bk.pd)} – ${L[bk.pl] ?? ""}`, `החזרה: ${d(bk.rd)} – ${L[bk.rl] ?? ""}`, `ימים: ${nights(bk.pd, bk.rd)} · אנשים: ${bk.ppl ?? ""}`, "",
      `שולם: €${c.paid_amount ?? pr.now ?? ""}`,
      ...(Number(pr.later) > 0 ? [`באיסוף, במזומן לבעל הקרוואן: €${pr.later}`] : []),
      ...(dep ? [`פיקדון באיסוף, במזומן (חוזר בהחזרה): €${dep}`] : []), "",
      "להביא לאיסוף: דרכון ורישיון נהיגה של כל נהג.", "לפני האיסוף נשלח לך את הטלפון של בעל הקרוואן ונתאם שעה (עד 20:00).", "",
      `שאלות? וואטסאפ: ${WA}`, "", "Ozora Camp",
    ] : [
      `Hello ${c.signer_name},`, "", "We received your payment and your booking is confirmed. Thank you!", "",
      `Motorhome: ${unit}`, `Pickup: ${d(bk.pd)} – ${L[bk.pl] ?? ""}`, `Return: ${d(bk.rd)} – ${L[bk.rl] ?? ""}`, `Days: ${nights(bk.pd, bk.rd)} · People: ${bk.ppl ?? ""}`, "",
      `Paid: €${c.paid_amount ?? pr.now ?? ""}`,
      ...(Number(pr.later) > 0 ? [`At pickup, in cash to the owner: €${pr.later}`] : []),
      ...(dep ? [`Deposit at pickup, in cash (refunded on return): €${dep}`] : []), "",
      "Bring to pickup: passport and driving licence of every driver.", "Before pickup we will send you the owner's phone number and agree on a time (until 20:00).", "",
      `Questions? WhatsApp: ${WA}`, "", "Ozora Camp",
    ]).join("\n");
    copy = `Confirmation sent to ${c.email} for #${c.ref} (${c.signer_name}).`;
    mark = () => db.from("rv_contracts").update({ confirm_sent_at: new Date().toISOString() }).eq("id", id);
  } else if (kind === "booking") {
    const { data: b } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (!b || b.status !== "confirmed" || b.confirm_sent_at || !b.email || b.source !== "website") return new Response("skip");
    const he = (b.lang ?? "he") === "he", T = he ? TYPE.he : TYPE.en;
    const sym = b.currency === "ILS" ? "₪" : b.currency === "HUF" ? "Ft " : "€";
    to = b.email;
    subject = he ? `ההזמנה אושרה – Ozora Camp` : `Booking confirmed – Ozora Camp`;
    text = (he ? [
      `שלום ${b.names},`, "", "ההזמנה שלך במתחם אושרה. תודה!", "",
      `סוג: ${T[b.req_type] ?? ""}`, `כניסה: ${d(b.check_in)}`, `יציאה: ${d(b.check_out)}`, `לילות: ${nights(b.check_in, b.check_out)} · אורחים: ${b.guests}`,
      ...(Number(b.received) > 0 ? [`שולם: ${sym}${b.received}`] : []), "",
      `מיקום המתחם: ${MAP}`, "", `שאלות? וואטסאפ: ${WA}`, "", "Ozora Camp",
    ] : [
      `Hello ${b.names},`, "", "Your booking at the camp is confirmed. Thank you!", "",
      `Type: ${T[b.req_type] ?? ""}`, `Check-in: ${d(b.check_in)}`, `Check-out: ${d(b.check_out)}`, `Nights: ${nights(b.check_in, b.check_out)} · Guests: ${b.guests}`,
      ...(Number(b.received) > 0 ? [`Paid: ${sym}${b.received}`] : []), "",
      `Camp location: ${MAP}`, "", `Questions? WhatsApp: ${WA}`, "", "Ozora Camp",
    ]).join("\n");
    copy = `Confirmation sent to ${b.email} (${b.names}, ${d(b.check_in)}–${d(b.check_out)}).`;
    mark = () => db.from("bookings").update({ confirm_sent_at: new Date().toISOString() }).eq("id", id);
  } else return new Response("bad kind", { status: 400 });

  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to, subject, text });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `Confirmation sent: ${subject}`, text: copy + "\n\n----\n" + text });
  } catch (e) {
    console.error("mail failed", e);
    return new Response("mail failed", { status: 500 });
  }
  await mark!();
  return new Response("sent");
});
