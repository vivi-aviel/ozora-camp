// Payment confirmation email to the customer. Sent ONLY when Aviel presses the button in the admin.
//   body: { kind: "booking" | "rv", id, amount, currency? }  + Authorization: Bearer <admin session>
// Rooms/caravans at the camp: name, phone, dates, amount paid, camp rules.
// Motorhomes: name, phone, dates, places, amount paid, rules + the owner's special terms + the agreements signed.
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
const SITE = "https://vivi-aviel.github.io/ozora-camp";
const WA = "+972 52-682-1668";
const MAP = "https://www.google.com/maps/dir/?api=1&destination=46.758056,18.546444";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const d = (s: string) => (s || "").slice(8, 10) + "/" + (s || "").slice(5, 7) + "/" + (s || "").slice(0, 4);
const nights = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const money = (n: number, cur: string) => (cur === "ILS" ? "₪" : cur === "HUF" ? "" : "€") + Number(n).toLocaleString("en-US") + (cur === "HUF" ? " Ft" : "");

const ROOM_RULES = {
  he: ["תשלום מלא מראש לאישור ההזמנה", "צ׳ק אאוט עד השעה 12:00", "אין ביטולים, החזרים או העברת הזמנה לאדם אחר",
    "מינימום 7 לילות. גם בהגעה מאוחרת או עזיבה מוקדמת, התשלום הוא על 7 לילות לפחות",
    "אין להזמין קרובים או חברים להתקלח או להיכנס למתחם. מי שלא לקח חדר יצטרך לעזוב, ומי שהזמין אותו לא יורשה לחזור"],
  en: ["Full payment upfront confirms the booking", "Check-out by 12:00", "No cancellations, refunds or transfers to another person",
    "7-night minimum – arriving late or leaving early still counts as at least 7 nights",
    "Guests without a booked room – including relatives, neighbours and friends – may not enter. Whoever invites them will not be allowed back"],
};
const RV_RULES = (dep: number) => ({
  he: ["נהג: גיל 25 ומעלה, לפחות 5 שנות רישיון, עד 2 נהגים", "מסמכים באיסוף: דרכון ורישיון נהיגה של כל נהג", "נסיעה בהונגריה בלבד", "דלק: מקבלים מלא ומחזירים מלא",
    ...(dep ? [`פיקדון: €${dep}, משולם במזומן לבעל הקרוואן באיסוף וחוזר בהחזרה אם אין נזק`] : []), `נזק קטן – לפי עלות התיקון בפועל (חשבונית). נזק גדול – עד €${dep || 1500} לכל היותר`,
    "איסוף והחזרה עד 20:00", "ביטול יותר מ-30 יום לפני האיסוף: 25% מסכום ההזמנה נשארים אצלנו, והיתרה מוחזרת", "ביטול פחות מ-30 יום לפני האיסוף: הסכום ששולם לא מוחזר",
    "העברת ההזמנה לאדם אחר רק בתיאום מראש עם Ozora Camp"],
  en: ["Driver: age 25+, at least 5 years licensed, up to 2 drivers", "Documents at pickup: passport and driving licence of every driver", "Driving within Hungary only", "Fuel: full to full",
    ...(dep ? [`Deposit: €${dep}, paid in cash to the owner at pickup and refunded on return if there is no damage`] : []), `Small damage – actual repair cost (invoice). Major damage – €${dep || 1500} maximum`,
    "Pickup and return until 20:00", "Cancellation more than 30 days before pickup: 25% of the booking amount stays with us, the rest is refunded", "Cancellation less than 30 days before pickup: the amount paid is not refunded",
    "Transfer to another person only with prior coordination with Ozora Camp"],
});
const PLACE: Record<string, Record<string, string>> = {
  he: { camp: "המתחם של Ozora Camp (סימונטורניה)", bud: "בודפשט", air: "שדה התעופה של בודפשט" },
  en: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" },
};
const BEDS: Record<string, Record<string, string>> = {
  he: { double: "מיטה זוגית", twin: "2 מיטות יחיד", singles3: "3 מיטות יחיד", double_single: "זוגית + יחיד" },
  en: { double: "Double bed", twin: "2 single beds", singles3: "3 single beds", double_single: "Double + single" },
};
const TYPE: Record<string, Record<string, string>> = {
  he: { room2: "חדר ל-2", room3: "חדר ל-3", caravan: "קרוואן במתחם" },
  en: { room2: "Room for 2", room3: "Room for 3", caravan: "Caravan at the camp" },
};

// Keeps phone numbers, links and other non-Hebrew bits left-to-right inside Hebrew text.
const ltr = (html: string) => html.replace(/(\+?\d[\d\s-]{6,}\d)/g, '<span dir="ltr" style="unicode-bidi:isolate">$1</span>');
const cell = (v: string) => (/[\u0590-\u05FF]/.test(v) ? esc(v) : `<span dir="ltr" style="unicode-bidi:isolate">${esc(v)}</span>`);
// Builds the email: rows of details, a list of rules, optional extra sections. Returns [html, text].
function build(he: boolean, title: string, hello: string, intro: string, rows: [string, string][], sections: { h: string; items: string[] }[], foot: string[]) {
  const dir = he ? "rtl" : "ltr", al = he ? "right" : "left";
  const html = `<div dir="${dir}" style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111;text-align:${al}">
<div style="background:#0A0A0A;color:#fff;border-radius:16px;padding:18px 20px"><div style="font-size:13px;opacity:.7">Ozora Camp</div><div style="font-size:22px;font-weight:bold;margin-top:4px">${esc(title)}</div></div>
<p style="font-size:15px;margin:18px 0 6px">${esc(hello)}</p><p style="font-size:15px;margin:0 0 14px">${esc(intro)}</p>
<table style="width:100%;border-collapse:collapse;font-size:15px;background:#F4F4F0;border-radius:12px">${rows.map(([k, v], i) => `<tr><td style="padding:9px 14px;color:#555;${i ? "border-top:1px solid #e3e1da;" : ""}">${esc(k)}</td><td style="padding:9px 14px;font-weight:bold;${i ? "border-top:1px solid #e3e1da;" : ""}">${cell(v)}</td></tr>`).join("")}</table>
${sections.map((s) => `<h3 style="font-size:16px;margin:20px 0 6px">${esc(s.h)}</h3><ul style="margin:0;padding-${he ? "right" : "left"}:20px;font-size:14px;line-height:1.6">${s.items.map((x) => `<li>${esc(x).replace(/(https?:\/\/\S+)/g, `<a href="$1" style="color:#0A0A0A;font-weight:bold">${he ? "לחצו כאן" : "open"}</a>`)}</li>`).join("")}</ul>`).join("")}
<p style="font-size:14px;margin:20px 0 0;color:#333">${foot.map((x) => ltr(esc(x)).replace(/(https?:\/\/\S+)/g, `<a href="$1" style="color:#0A0A0A;font-weight:bold">${he ? "לחצו כאן" : "open"}</a>`)).join("<br>")}</p></div>`;
  const text = [title, "", hello, intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), ...sections.flatMap((s) => ["", s.h, ...s.items.map((x) => "- " + x)]), "", ...foot].join("\n");
  return [html, text];
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const { data: ud } = await db.auth.getUser(jwt);
  const uid = ud?.user?.id;
  const { data: adm } = uid ? await db.from("admins").select("user_id").eq("user_id", uid).maybeSingle() : { data: null };
  if (!adm) return json({ error: "forbidden" }, 403);
  const kind = String(b.kind ?? ""), id = String(b.id ?? ""), amount = Number(b.amount);
  if (!/^[0-9a-f-]{36}$/.test(id) || !(amount >= 0)) return json({ error: "bad" }, 400);
  const now = new Date().toISOString();
  let to = "", subject = "", html = "", text = "", after: () => Promise<unknown>;

  if (kind === "rv") {
    const { data: c } = await db.from("rv_contracts").select("*").eq("id", id).maybeSingle();
    if (!c) return json({ error: "notfound" }, 404);
    if (!c.email) { const { data: rq } = await db.from("rv_requests").select("data").eq("ref", c.ref).maybeSingle(); c.email = rq?.data?.email ?? null; }
    if (!c.email) return json({ error: "noemail" }, 400);
    const bk = c.booking?.booking ?? {}, he = (c.booking?.lang ?? "en") === "he", L = he ? "he" : "en";
    const { data: u } = await db.from("rentals").select("name_he,name_en,price,terms_he,terms_en").eq("slug", bk.type).maybeSingle();
    const unit = (he ? u?.name_he : u?.name_en) ?? bk.type, dep = Number(u?.price?.deposit) || 0;
    const special = String((he ? u?.terms_he : u?.terms_en) || u?.terms_en || u?.terms_he || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const signed = new Date(c.signed_at).toLocaleDateString(he ? "he-IL" : "en-GB");
    const rows: [string, string][] = he
      ? [["שם", c.signer_name], ["טלפון", c.phone ?? ""], ["קרוואן", unit], ["איסוף", `${d(bk.pd)} · ${PLACE.he[bk.pl] ?? ""}`], ["החזרה", `${d(bk.rd)} · ${PLACE.he[bk.rl] ?? ""}`], ["ימים", String(nights(bk.pd, bk.rd))], ["אנשים", String(bk.ppl ?? "")], ["מספר הזמנה", "#" + c.ref], ["שולם", money(amount, "EUR")]]
      : [["Name", c.signer_name], ["Phone", c.phone ?? ""], ["Motorhome", unit], ["Pickup", `${d(bk.pd)} · ${PLACE.en[bk.pl] ?? ""}`], ["Return", `${d(bk.rd)} · ${PLACE.en[bk.rl] ?? ""}`], ["Days", String(nights(bk.pd, bk.rd))], ["People", String(bk.ppl ?? "")], ["Booking no.", "#" + c.ref], ["Paid", money(amount, "EUR")]];
    const sections = [
      { h: he ? "הכללים שעליהם התחייבת" : "The rules you agreed to", items: RV_RULES(dep)[L] },
      ...(special.length ? [{ h: he ? "תנאים מיוחדים של בעל הקרוואן" : "The owner's special terms", items: special }] : []),
      { h: he ? "ההסכמים שחתמת עליהם" : "The agreements you signed", items: he
        ? [`הסכם א׳ – הסכם שכירות בינך לבין בעל הקרוואן (נחתם ב-${signed})`, `הסכם ב׳ – הסכם תיווך בינך לבין Ozora Camp (נחתם ב-${signed})`, `הנוסח המלא של ההסכמים: ${SITE}/rv-terms.html`]
        : [`Agreement A – rental agreement between you and the motorhome owner (signed ${signed})`, `Agreement B – agency agreement between you and Ozora Camp (signed ${signed})`, `Full text of the agreements: ${SITE}/rv-terms.html`] },
    ];
    const foot = he
      ? [`באיסוף משלמים לבעל הקרוואן רק את הפיקדון${dep ? ` (€${dep}, במזומן)` : ""}.`, "לפני האיסוף נשלח לך את הטלפון של בעל הקרוואן ונתאם שעה.", `שאלות? וואטסאפ: ${WA}`, "", "נסיעה טובה! Ozora Camp"]
      : [`At pickup you pay the owner only the deposit${dep ? ` (€${dep}, cash)` : ""}.`, "Before pickup we will send you the owner's phone number and agree on a time.", `Questions? WhatsApp: ${WA}`, "", "Have a great trip! Ozora Camp"];
    to = c.email;
    subject = he ? `אישור תשלום – ${unit} (#${c.ref})` : `Payment confirmation – ${unit} (#${c.ref})`;
    [html, text] = build(he, he ? "אישור תשלום" : "Payment confirmation", he ? `שלום ${c.signer_name},` : `Hello ${c.signer_name},`,
      he ? "קיבלנו את התשלום שלך וההזמנה סגורה. אלה הפרטים:" : "We received your payment and your booking is confirmed. Here are the details:", rows, sections, foot);
    after = () => db.from("rv_contracts").update({ paid_at: c.paid_at ?? now, paid_amount: amount, confirm_sent_at: now }).eq("id", id);
  } else if (kind === "booking") {
    const { data: bk } = await db.from("bookings").select("*").eq("id", id).maybeSingle();
    if (!bk) return json({ error: "notfound" }, 404);
    if (bk.status !== "confirmed") return json({ error: "notconfirmed" }, 409);
    if (!bk.email) return json({ error: "noemail" }, 400);
    const cur = ["EUR", "ILS", "HUF"].includes(String(b.currency)) ? String(b.currency) : (bk.currency || "EUR");
    const he = (bk.lang ?? "he") !== "en", L = he ? "he" : "en";
    const n = nights(bk.check_in, bk.check_out);
    const rows: [string, string][] = he
      ? [["שם", bk.names], ["טלפון", bk.phone ?? ""], ["סוג", TYPE.he[bk.req_type] ?? ""], ["כניסה", d(bk.check_in)], ["יציאה", `${d(bk.check_out)} (עד 12:00)`], ["לילות", String(n)], ["אורחים", String(bk.guests)], ...(bk.beds ? [["מיטות", BEDS.he[bk.beds] ?? ""] as [string, string]] : []), ["שולם", money(amount, cur)]]
      : [["Name", bk.names], ["Phone", bk.phone ?? ""], ["Type", TYPE.en[bk.req_type] ?? ""], ["Check-in", d(bk.check_in)], ["Check-out", `${d(bk.check_out)} (by 12:00)`], ["Nights", String(n)], ["Guests", String(bk.guests)], ...(bk.beds ? [["Beds", BEDS.en[bk.beds] ?? ""] as [string, string]] : []), ["Paid", money(amount, cur)]];
    const sections = [{ h: he ? "הכללים שעליהם התחייבת בהזמנה" : "The rules you agreed to when booking", items: ROOM_RULES[L] }];
    const foot = he
      ? [`ניווט למתחם: ${MAP}`, `כל פרטי ההזמנה והסביבה: ${SITE}/summary.html?b=${bk.id}`, `שאלות? וואטסאפ: ${WA}`, "", "נתראה! Ozora Camp"]
      : [`Directions to the camp: ${MAP}`, `Your booking and the area: ${SITE}/summary.html?b=${bk.id}`, `Questions? WhatsApp: ${WA}`, "", "See you soon! Ozora Camp"];
    to = bk.email;
    subject = he ? "אישור תשלום – Ozora Camp" : "Payment confirmation – Ozora Camp";
    [html, text] = build(he, he ? "אישור תשלום" : "Payment confirmation", he ? `שלום ${bk.names},` : `Hello ${bk.names},`,
      he ? "קיבלנו את התשלום שלך וההזמנה במתחם סגורה. אלה הפרטים:" : "We received your payment and your booking at the camp is confirmed. Here are the details:", rows, sections, foot);
    after = () => db.from("bookings").update({ confirm_sent_at: now }).eq("id", id);
  } else return json({ error: "bad" }, 400);

  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to, subject, text, html });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `[copy] ${subject}`, text: `Sent to ${to}\n\n${text}`, html: `<p style="font-family:Arial">Sent to ${esc(to)}</p>${html}` });
  } catch (e) {
    console.error("mail failed", e);
    return json({ error: "mail" }, 500);
  }
  await after();
  return json({ ok: true, to });
});
