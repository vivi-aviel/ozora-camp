// Payment confirmation email to the customer. Sent ONLY when Aviel presses the button in the admin.
//   body: { kind: "booking" | "rv", id, amount, currency? }  + Authorization: Bearer <admin session>
// Rooms/caravans at the camp: name, phone, dates, amount paid, camp rules.
// Apartments: name, phone, dates, exact address, app link + QR, rules.
// Motorhomes: name, phone, dates, places, amount paid, rules + the owner's special terms + the agreements signed.
// Apartments and motorhomes: + the app section (SYNC Need 5, exact text), QR + button, the guide PDF attached,
// and a Hungarian email to the owner (no guest price, email or phone). Login: phone + the code Aviel types in the payment form (optional).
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
const APT_RULES = (cin: string, cout: string, g: number) => ({
  he: ["תשלום מלא מראש מאשר את ההזמנה", `כניסה מהשעה ${cin}, יציאה עד ${cout}`, "אין ביטולים, החזרים או העברת הזמנה לאדם אחר",
    `לינה רק ל־${g} האורחים שבהזמנה. אורחים נוספים רק בתיאום ובתשלום מראש`, "אסור לעשן בתוך הבית. שקט אחרי 22:00 – מכבדים את השכנים",
    "משאירים את הבית מסודר. נזק שנגרם משולם על ידי האורח", "קשר עם המארח רק דרך האפליקציה"],
  en: ["Full payment upfront confirms the booking", `Check-in from ${cin}, check-out by ${cout}`, "No cancellations, refunds or transfers to another person",
    `Only the ${g} guests in the booking may stay. Extra guests only by prior arrangement and payment`, "No smoking indoors. Quiet after 22:00 – please respect the neighbours",
    "Leave the house tidy. Any damage is paid by the guest", "Contact with the host only through the app"],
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

// ---- App section for closing emails (SYNC Need 5 – text copied exactly from the apps chat) ----
const PDF = `${SITE}/assets/pdf/`;
type GL = "he" | "en" | "es";
const gLang = (x: unknown): GL => (x === "he" || x === "es" ? x : "en");      // hu / unknown → en
const HOST: Record<"apt" | "mh", Record<GL, string>> = {
  apt: { he: "בעל הדירה", en: "the host", es: "el anfitrión" },
  mh: { he: "בעל הקרוואן", en: "the motorhome owner", es: "el dueño de la autocaravana" },
};
// Each block: [title, intro, translate, btnLabel, installTitle, iphone, android, notify, pdf, (login)]
const GUEST_TXT: Record<GL, (h: string) => string[]> = {
  he: (h) => ["📲 הורידו את האפליקציה של Ozora Camp",
    `דרך האפליקציה אתם מחוברים ישירות ל${h}: מדברים איתו, מבקשים דברים, מדווחים על תקלה ומקבלים שירות בכל מה שתצטרכו – לאורך כל ההזמנה.`,
    `🌍 **האפליקציה מתרגמת הכל אוטומטית.** רוב ההונגרים לא מדברים אנגלית – אתם כותבים בעברית, ${h} קורא בהונגרית, והתשובה שלו מגיעה אליכם בעברית.`,
    "פתחו את האפליקציה", "התקנה (דקה אחת):",
    "🍎 אייפון: פותחים בספארי ← כפתור השיתוף ⬆️ ← „הוספה למסך הבית\" ← „הוספה\"",
    "🤖 אנדרואיד: פותחים בכרום ← ⋮ ← „התקנת אפליקציה\"",
    `**🔔 הכי חשוב – להפעיל התראות!** פותחים את האפליקציה מהאייקון במסך הבית, לוחצים „הפעילו התראות" ← „אישור". בלי זה לא תדעו כש${h} עונה לכם. באייפון ההתראות עובדות רק כשפותחים מהאייקון.`,
    "📎 מצורף מדריך מלא (PDF): מה יש באפליקציה ואיך משתמשים בה.", "המדריך גם באתר"],
  en: (h) => ["📲 Download the Ozora Camp app",
    `The app connects you directly with ${h}: chat, ask for things, report a problem and get help with anything you need – for your whole booking.`,
    `🌍 **The app translates everything automatically.** Most Hungarians don't speak English – you write in English, ${h} reads it in Hungarian, and the reply reaches you in English.`,
    "Open the app", "Install (one minute):",
    "🍎 iPhone: open in Safari → Share ⬆️ → \"Add to Home Screen\" → \"Add\"",
    "🤖 Android: open in Chrome → ⋮ → \"Install app\"",
    `**🔔 Most important – turn on notifications!** Open the app from the home-screen icon, tap "Turn on notifications" → "Allow". Without it you won't know when ${h} replies. On iPhone, notifications only work when you open the app from the icon.`,
    "📎 Full guide attached (PDF): what's in the app and how to use it.", "The guide online"],
  es: (h) => ["📲 Descarga la app de Ozora Camp",
    `La app te conecta directamente con ${h}: chatea, pide lo que necesites, avisa de un problema y recibe ayuda en todo – durante toda tu reserva.`,
    `🌍 **La app lo traduce todo automáticamente.** La mayoría de los húngaros no habla inglés – tú escribes en español, ${h} lo lee en húngaro y su respuesta te llega en español.`,
    "Abrir la app", "Instalar (un minuto):",
    "🍎 iPhone: ábrela en Safari → Compartir ⬆️ → \"Añadir a pantalla de inicio\" → \"Añadir\"",
    "🤖 Android: ábrela en Chrome → ⋮ → \"Instalar aplicación\"",
    `**🔔 Lo más importante – ¡activa los avisos!** Abre la app desde el icono de la pantalla de inicio, pulsa "Activar avisos" → "Permitir". Sin esto no sabrás cuándo ${h} te responde. En iPhone, los avisos solo funcionan si abres la app desde el icono.`,
    "📎 Guía completa adjunta (PDF): qué hay en la app y cómo usarla.", "La guía en la web"],
};
const OWNER_TXT_HU = ["📲 Az Ozora Camp app – csak így tudsz a vendégeiddel beszélni",
  "A vendégeiddel kizárólag az appon keresztül tartod a kapcsolatot: üzenetek, kérések, hibák és vészhelyzet – minden egy helyen.",
  "🌍 **Az app mindent automatikusan lefordít.** Nem kell angolul tudnod: te magyarul írsz, a vendég a saját nyelvén (angolul, héberül, spanyolul) kapja meg – az ő üzenetét pedig magyarul olvasod.",
  "Az app megnyitása", "Telepítés (1 perc):",
  "🍎 iPhone: nyisd meg Safariban → Megosztás ⬆️ → „Főképernyőhöz adás\" → „Hozzáadás\"",
  "🤖 Android: nyisd meg Chrome-ban → ⋮ → „Alkalmazás telepítése\"",
  "**🔔 A legfontosabb – kapcsold be az értesítéseket!** Nyisd meg az appot a kezdőképernyő ikonjáról, koppints: „Bekapcsolás\" → „Engedélyezés\". Enélkül nem tudod, ha a vendég ír, kér valamit vagy baj van. iPhone-on az értesítés csak az ikonról megnyitva működik. Vészhelyzetnél nyomd meg: „Láttam\".",
  "📎 Csatolva: Partner kézikönyv (PDF) – mi van az appban és hogyan használd.", "Kézikönyv online",
  "🔑 **Belépés az appba** · Felhasználónév: a telefonszámod · Belépési kód: Aviel küldi el neked"];
const bold = (s: string) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
const plain = (s: string) => s.replace(/\*\*/g, "");
// Builds the app section: title → intro → translation → QR + button → (login) → install → notifications → PDF line → guide link.
function appSection(t: string[], rtl: boolean, link: string, guide: string): { html: string; text: string } {
  const [title, intro, tr, btn, instT, ios, andr, notif, pdf, guideL, login] = t;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=8&data=${encodeURIComponent(link)}`;
  const p = (x: string, st = "") => `<p style="font-size:15px;line-height:1.55;margin:8px 0;${st}">${bold(x)}</p>`;
  const html = `<div dir="${rtl ? "rtl" : "ltr"}" style="margin:22px 0 6px;padding:16px 18px;border:2px solid #0A0A0A;border-radius:16px;text-align:${rtl ? "right" : "left"}">
<div style="font-size:19px;font-weight:bold;margin-bottom:6px">${esc(title)}</div>${p(intro)}${p(tr)}
<div style="text-align:center;margin:14px 0"><img src="${qr}" width="180" height="180" alt="QR" style="border-radius:12px"><br><a href="${link}" style="display:inline-block;margin-top:10px;background:#0A0A0A;color:#fff;text-decoration:none;padding:13px 26px;border-radius:999px;font-weight:bold;font-size:16px">${esc(btn)}</a></div>
${login ? `<div style="background:#E6F4EA;border:1px solid #9BD3AE;border-radius:12px;padding:12px 16px;margin:14px 0;font-size:17px;line-height:1.7">${bold(login).replace(/ · /g, "<br>")}</div>` : ""}<p style="font-size:15px;margin:12px 0 4px"><b>${esc(instT)}</b></p>${p(ios, "margin:4px 0")}${p(andr, "margin:4px 0")}
<div style="background:#FFF4D6;border-radius:12px;padding:10px 14px;margin:12px 0">${p(notif, "margin:0")}</div>${p(pdf)}
<p style="font-size:14px;margin:6px 0 0"><a href="${guide}" style="color:#0A0A0A;font-weight:bold">${esc(guideL)}</a></p></div>`;
  const text = [title, plain(intro), plain(tr), `${btn}: ${link}`, ...(login ? [plain(login)] : []), "", instT, ios, andr, "", plain(notif), "", pdf, `${guideL}: ${guide}`].join("\n");
  return { html, text };
}
const guestApp = (lang: GL, kind: "apt" | "mh", link: string) =>
  appSection(GUEST_TXT[lang](HOST[kind][lang]), lang === "he", link, `${SITE}/help.html?l=${lang}${kind === "mh" ? "&k=mh" : ""}`);
// Login line: with the phone (username) and the code Aviel typed in the payment form (the code is not stored anywhere).
const ownerApp = (phone = "", code = "") => appSection(code ? [...OWNER_TXT_HU.slice(0, -1),
  `🔑 **Belépés az appba** · Felhasználónév (telefonszám): **${String(phone).replace(/\D/g, "").slice(-9)}** · Belépési kód: **${code}**`] : OWNER_TXT_HU, false, `${SITE}/host.html`, `${SITE}/host-help.html`);
const guestPdf = (lang: GL, kind: "apt" | "mh") => kind === "mh" ? `Ozora-Camp-app-guide-motorhome-${lang}.pdf` : `Ozora-Camp-app-guide-${lang}.pdf`;
const OWNER_PDF = "Ozora-Camp-partner-kezikonyv-hu.pdf";
async function pdf(name: string) {
  try { const r = await fetch(PDF + name); if (!r.ok) throw new Error(String(r.status)); return [{ filename: name, content: new Uint8Array(await r.arrayBuffer()), contentType: "application/pdf" }]; }
  catch (e) { console.error("pdf fetch failed", name, String(e)); return []; }
}
// Calendar file (.ics) – one all-day event from first to last day, opens in Google/Apple/Outlook calendar.
function ics(uid: string, title: string, from: string, to: string, place: string, note: string, inclusive = true) {
  const D = (x: string) => String(x || "").slice(0, 10).replace(/-/g, "");
  const end = new Date(String(to).slice(0, 10) + "T00:00:00Z"); if (inclusive) end.setUTCDate(end.getUTCDate() + 1);
  const e = (x: string) => String(x ?? "").replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ozora Camp//Booking//EN", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "BEGIN:VEVENT",
    `UID:${uid}@ozora-camp`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${D(from)}`, `DTEND;VALUE=DATE:${D(end.toISOString())}`,
    `SUMMARY:${e(title)}`, ...(place ? [`LOCATION:${e(place)}`] : []), `DESCRIPTION:${e(note)}`, "END:VEVENT", "END:VCALENDAR"].join("\r\n");
  return { filename: "Ozora-Camp.ics", content: body, contentType: "text/calendar; charset=utf-8; method=PUBLISH" };
}
const isTest = (name: unknown) => String(name ?? "").trim().toUpperCase().startsWith("TEST");
// Guest note → owner's language (DeepL, secret DEEPL_API_KEY). null = no key / same language / error.
async function tr(text: string, to: "hu" | "en" | "he"): Promise<string | null> {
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
// Hungarian email to the owner when a booking of his is confirmed. No guest price, email or phone. Never a PIN.
function ownerMail(title: string, intro: string, rows: [string, string][], phone = "", code = "", signed = "") {
  const app = ownerApp(phone, code);
  // Motorhomes: link to both agreements with the guest's signature (no phone, email or price) – for the owner to keep.
  const sg = signed ? { html: `<div style="margin:18px 0 0;padding:14px 16px;border:2px solid #1f7a4d;border-radius:14px;background:#f3faf6"><div style="font-size:16px;font-weight:bold;margin-bottom:6px">✍️ Az aláírt szerződések</div><div style="font-size:14px;line-height:1.55;margin-bottom:10px">A bérleti szerződés (A) és a közvetítői szerződés (B) a vendég aláírásával, nevével, útlevél- és jogosítványszámával és az aláírás idejével. Őrizd meg, ha szükség lenne rá.</div><a href="${signed}" style="display:inline-block;background:#1f7a4d;color:#fff;text-decoration:none;padding:11px 20px;border-radius:999px;font-weight:bold;font-size:15px">Szerződések megnyitása</a></div>`, text: `Az aláírt szerződések (a vendég aláírásával): ${signed}` } : { html: "", text: "" };
  return build(false, title, "Szia!", intro, rows, [], ["Köszönöm! Aviel – Ozora Camp"], { html: sg.html + app.html, text: [sg.text, app.text].filter(Boolean).join("\n\n") });
}

// Keeps phone numbers, links and other non-Hebrew bits left-to-right inside Hebrew text.
const ltr = (html: string) => html.replace(/(\+?\d[\d\s-]{6,}\d)/g, '<span dir="ltr" style="unicode-bidi:isolate">$1</span>');
const cell = (v: string) => (/[\u0590-\u05FF]/.test(v) ? esc(v) : `<span dir="ltr" style="unicode-bidi:isolate">${esc(v)}</span>`);
// Builds the email: rows of details, a list of rules, optional extra sections. Returns [html, text].
function build(he: boolean, title: string, hello: string, intro: string, rows: [string, string][], sections: { h: string; items: string[] }[], foot: string[], after: { html: string; text: string } = { html: "", text: "" }) {
  const dir = he ? "rtl" : "ltr", al = he ? "right" : "left";
  const html = `<div dir="${dir}" style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111;text-align:${al}">
<div style="background:#0A0A0A;color:#fff;border-radius:16px;padding:18px 20px"><div style="font-size:13px;opacity:.7">Ozora Camp</div><div style="font-size:22px;font-weight:bold;margin-top:4px">${esc(title)}</div></div>
<p style="font-size:15px;margin:18px 0 6px">${esc(hello)}</p><p style="font-size:15px;margin:0 0 14px">${esc(intro)}</p>
<table style="width:100%;border-collapse:collapse;font-size:15px;background:#F4F4F0;border-radius:12px">${rows.map(([k, v], i) => `<tr><td style="padding:9px 14px;color:#555;${i ? "border-top:1px solid #e3e1da;" : ""}">${esc(k)}</td><td style="padding:9px 14px;font-weight:bold;${i ? "border-top:1px solid #e3e1da;" : ""}">${cell(v)}</td></tr>`).join("")}</table>${after.html}
${sections.map((s) => `<h3 style="font-size:16px;margin:20px 0 6px">${esc(s.h)}</h3><ul style="margin:0;padding-${he ? "right" : "left"}:20px;font-size:14px;line-height:1.6">${s.items.map((x) => `<li>${esc(x).replace(/(https?:\/\/\S+)/g, `<a href="$1" style="color:#0A0A0A;font-weight:bold">${he ? "לחצו כאן" : "open"}</a>`)}</li>`).join("")}</ul>`).join("")}
<p style="font-size:14px;margin:20px 0 0;color:#333">${foot.map((x) => ltr(esc(x)).replace(/(https?:\/\/\S+)/g, `<a href="$1" style="color:#0A0A0A;font-weight:bold">${he ? "לחצו כאן" : "open"}</a>`)).join("<br>")}</p></div>`;
  const text = [title, "", hello, intro, "", ...rows.map(([k, v]) => `${k}: ${v}`), ...(after.text ? ["", after.text] : []), ...sections.flatMap((s) => ["", s.h, ...s.items.map((x) => "- " + x)]), "", ...foot].join("\n");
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
  const typedCode = String(b.owner_code ?? "").trim().slice(0, 40);   // optional, typed by Aviel in the payment form
  // Owner login code: the one Aviel set in admin/apts.html (apt_host_pins.pin_plain, service_role only), else the typed one.
  const codeOf = async (providerId: unknown) => {
    if (!providerId) return typedCode;
    const { data } = await db.from("apt_host_pins").select("pin_plain").eq("provider_id", providerId).maybeSingle();
    return String(data?.pin_plain ?? "").trim() || typedCode;
  };
  if (!/^[0-9a-f-]{36}$/.test(id) || !(amount >= 0)) return json({ error: "bad" }, 400);
  const now = new Date().toISOString();
  let to = "", subject = "", html = "", text = "", after: () => Promise<unknown>;
  let att: any[] = [];
  let owner: { to: string; subject: string; html: string; text: string; att: any[] } | null = null, ownerNote = "";

  if (kind === "rv") {
    const { data: c } = await db.from("rv_contracts").select("*").eq("id", id).maybeSingle();
    if (!c) return json({ error: "notfound" }, 404);
    if (!c.email) { const { data: rq } = await db.from("rv_requests").select("data").eq("ref", c.ref).maybeSingle(); c.email = rq?.data?.email ?? null; }
    if (!c.email) return json({ error: "noemail" }, 400);
    const bk = c.booking?.booking ?? {}, he = (c.booking?.lang ?? "en") === "he", L = he ? "he" : "en";
    const { data: rq } = await db.from("rv_requests").select("id,token,data").eq("ref", c.ref).maybeSingle();
    const gl = gLang(c.booking?.lang ?? rq?.data?.lang);
    const days = Number(c.booking?.days) || nights(bk.pd, bk.rd) + 1;   // pickup and return day both count
    const { data: u } = await db.from("rentals").select("name_he,name_en,price,terms_he,terms_en").eq("slug", bk.type).maybeSingle();
    const unit = (he ? u?.name_he : u?.name_en) ?? bk.type, dep = Number(u?.price?.deposit) || 0;
    const special = String((he ? u?.terms_he : u?.terms_en) || u?.terms_en || u?.terms_he || "").split("\n").map((x) => x.trim()).filter(Boolean);
    const signed = new Date(c.signed_at).toLocaleDateString(he ? "he-IL" : "en-GB");
    const rows: [string, string][] = he
      ? [["שם", c.signer_name], ["טלפון", c.phone ?? ""], ["קרוואן", unit], ["איסוף", `${d(bk.pd)}${bk.pt ? " " + bk.pt : ""} · ${PLACE.he[bk.pl] ?? ""}`], ["החזרה", `${d(bk.rd)}${bk.rt ? " " + bk.rt : ""} · ${PLACE.he[bk.rl] ?? ""}`], ...(bk.fl ? [["טיסה", String(bk.fl)] as [string, string]] : []), ["ימים", String(days)], ["אנשים", String(bk.ppl ?? "")], ["מספר הזמנה", "#" + c.ref], ["שולם", money(amount, "EUR")]]
      : [["Name", c.signer_name], ["Phone", c.phone ?? ""], ["Motorhome", unit], ["Pickup", `${d(bk.pd)}${bk.pt ? " " + bk.pt : ""} · ${PLACE.en[bk.pl] ?? ""}`], ["Return", `${d(bk.rd)}${bk.rt ? " " + bk.rt : ""} · ${PLACE.en[bk.rl] ?? ""}`], ...(bk.fl ? [["Flight", String(bk.fl)] as [string, string]] : []), ["Days", String(days)], ["People", String(bk.ppl ?? "")], ["Booking no.", "#" + c.ref], ["Paid", money(amount, "EUR")]];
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
    const appLink = rq ? `${SITE}/apt.html?b=${rq.id}&k=${rq.token}` : "";
    [html, text] = build(he, he ? "אישור תשלום" : "Payment confirmation", he ? `שלום ${c.signer_name},` : `Hello ${c.signer_name},`,
      he ? "קיבלנו את התשלום שלך וההזמנה סגורה. אלה הפרטים:" : "We received your payment and your booking is confirmed. Here are the details:", rows, sections, foot,
      appLink ? guestApp(gl, "mh", appLink) : undefined);
    const PLC: Record<string, string> = { camp: "Ozora Camp, Simontornya", bud: "Budapest", air: "Budapest Airport" };
    att = [...(appLink ? await pdf(guestPdf(gl, "mh")) : []), ics("rv-" + c.ref, `🚐 ${unit} – Ozora Camp #${c.ref}`, bk.pd, bk.rd, PLC[bk.pl] ?? "", `${appLink}`, true)];
    // Owner (Hungarian): no guest price, email or phone.
    const { data: ru } = await db.from("rentals").select("name_hu,name_en,provider_id").eq("slug", bk.type).maybeSingle();
    const { data: pv } = ru ? await db.from("providers").select("email,phone").eq("id", ru.provider_id).maybeSingle() : { data: null };
    const PH: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapesti repülőtér" };
    const oTo = isTest(c.signer_name) ? AVIEL : String(pv?.email ?? "").trim();
    if (oTo) {
      const [oh, ot] = ownerMail("Visszaigazolt foglalás", "A foglalás végleges, a vendég kifizette. A részletek:", [
        ["Vendég", await first(c.signer_name)], ["Lakóautó", ru?.name_hu || ru?.name_en || bk.type], ["Átvétel", `${d(bk.pd)}${bk.pt ? " " + bk.pt : ""} · ${PH[bk.pl] ?? ""}`], ["Visszaadás", `${d(bk.rd)}${bk.rt ? " " + bk.rt : ""} · ${PH[bk.rl] ?? ""}`], ...(bk.fl ? [["Járatszám", String(bk.fl)] as [string, string]] : []),
        ["Napok", String(days)], ["Személyek", String(bk.ppl ?? "")], ["Foglalási szám", "#" + c.ref], ...(await (async () => {
          // the owner's own amount (never the guest price)
          const { data: oc } = await db.from("rental_costs").select("owner_price").eq("slug", bk.type).maybeSingle();
          const o = oc?.owner_price ?? {}, ol = o.legs ?? null, oRent = days * (Number(o.day) || 0), oFixed = Number(o.fixed) || 0;
          const oDel = ol ? (Number(ol[bk.pl]) || 0) + (Number(ol[bk.rl]) || 0) : 0;
          const r: [string, string][] = [["A te díjad – bérleti díj", `${days} nap × €${Number(o.day) || 0} = €${oRent}`]];
          if (oFixed) r.push(["Fix díj", `€${oFixed}`]); if (oDel) r.push(["Átadás / visszavétel", `€${oDel}`]);
          r.push(["A te díjad összesen", `€${oRent + oFixed + oDel}`]); if (dep) r.push(["Kaució (készpénzben neked, átvételkor)", `€${dep}`]);
          return r; })()), ...(rq?.data?.note ? [["Megjegyzés a bérlőtől", (await tr(String(rq.data.note), "hu")) ?? String(rq.data.note)] as [string, string]] : [])], String(pv?.phone ?? ""), await codeOf(ru?.provider_id), c.owner_token ? `${SITE}/rv-terms.html?l=en&c=${c.id}&k=${c.owner_token}` : "");
      owner = { to: oTo, subject: `${isTest(c.signer_name) ? "[TEST → owner] " : ""}Visszaigazolt foglalás #${c.ref} – ${d(bk.pd)}–${d(bk.rd)}`, html: oh, text: ot, att: [...(await pdf(OWNER_PDF)), ics("rv-own-" + c.ref, `🚐 Ozora Camp #${c.ref} – ${await first(c.signer_name)}`, bk.pd, bk.rd, PH[bk.pl] ?? "", `${SITE}/host.html`, true)] };
    } else ownerNote = "owner has no email";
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
  } else if (kind === "apt") {
    const { data: bk } = await db.from("apt_bookings").select("*").eq("id", id).maybeSingle();
    if (!bk) return json({ error: "notfound" }, 404);
    if (bk.status === "cancelled") return json({ error: "cancelled" }, 409);
    if (!bk.email) return json({ error: "noemail" }, 400);
    const { data: clash } = await db.from("apt_bookings").select("id").eq("rental_slug", bk.rental_slug).eq("status", "confirmed").neq("id", bk.id).lt("check_in", bk.check_out).gt("check_out", bk.check_in).limit(1);
    if (clash && clash.length) return json({ error: "busy" }, 409);
    const { data: u } = await db.from("rentals").select("name_he,name_en,drive_min").eq("slug", bk.rental_slug).maybeSingle();
    const { data: rc } = await db.from("rental_costs").select("owner_price,address").eq("slug", bk.rental_slug).maybeSingle();
    const o = rc?.owner_price ?? {}, addr = String(rc?.address ?? "");
    const he = bk.lang === "he", L = he ? "he" : "en";
    const unit = (he ? u?.name_he : u?.name_en) ?? bk.rental_slug, n = nights(bk.check_in, bk.check_out);
    const cin = String(o.checkin || "15:00"), cout = String(o.checkout || "11:00");
    const cur = ["EUR", "ILS", "HUF"].includes(String(b.currency)) ? String(b.currency) : "EUR";
    const app = `${SITE}/apt.html?b=${bk.id}&k=${bk.app_token}`;
    const nav = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addr)}`;
    const waze = `https://waze.com/ul?q=${encodeURIComponent(addr)}&navigate=yes`;
    const rows: [string, string][] = he
      ? [["שם", bk.guest_name], ["טלפון", bk.phone ?? ""], ["מקום לינה", unit], ["כתובת", addr], ["כניסה", `${d(bk.check_in)} (מ־${cin})`], ["יציאה", `${d(bk.check_out)} (עד ${cout})`], ["לילות", String(n)], ["אורחים", String(bk.guests)], ["מספר הזמנה", "#" + bk.ref], ["שולם", money(amount, cur)]]
      : [["Name", bk.guest_name], ["Phone", bk.phone ?? ""], ["Accommodation", unit], ["Address", addr], ["Check-in", `${d(bk.check_in)} (from ${cin})`], ["Check-out", `${d(bk.check_out)} (by ${cout})`], ["Nights", String(n)], ["Guests", String(bk.guests)], ["Booking no.", "#" + bk.ref], ["Paid", money(amount, cur)]];
    const sections = [
      { h: he ? "הכללים שעליהם התחייבת" : "The rules you agreed to", items: APT_RULES(cin, cout, bk.guests)[L] },
    ];
    const foot = he
      ? [`Google Maps: ${nav}`, `Waze: ${waze}`, `שאלות? וואטסאפ: ${WA}`, "", "נתראה! Ozora Camp"]
      : [`Google Maps: ${nav}`, `Waze: ${waze}`, `Questions? WhatsApp: ${WA}`, "", "See you soon! Ozora Camp"];
    to = bk.email;
    subject = he ? `אישור הזמנה – ${unit} (#${bk.ref})` : `Booking confirmation – ${unit} (#${bk.ref})`;
    const gl = gLang(bk.lang);
    const navBtn = (href: string, label: string, bg: string) => `<a href="${href}" style="display:inline-block;margin:4px;background:${bg};color:#fff;text-decoration:none;padding:11px 18px;border-radius:999px;font-weight:bold;font-size:15px">${label}</a>`;
    const navHtml = `<div style="text-align:center;margin:14px 0 0"><div style="font-size:13px;color:#555;margin-bottom:4px">${he ? "ניווט לכתובת" : "Navigate to the address"}</div>${navBtn(nav, "📍 Google Maps", "#1A73E8")}${navBtn(waze, "🚗 Waze", "#05A8E6")}</div>`;
    const ga = guestApp(gl, "apt", app);
    [html, text] = build(he, he ? "אישור הזמנה" : "Booking confirmation", he ? `שלום ${bk.guest_name},` : `Hello ${bk.guest_name},`,
      he ? "קיבלנו את התשלום שלך וההזמנה סגורה. אלה הפרטים:" : "We received your payment and your booking is confirmed. Here are the details:", rows, sections, foot,
      { html: navHtml + ga.html, text: ga.text });
    att = [...(await pdf(guestPdf(gl, "apt"))), ics("apt-" + bk.ref, `🏠 ${unit} – Ozora Camp #${bk.ref}`, bk.check_in, bk.check_out, addr, `${he ? "כניסה" : "Check-in"} ${cin} · ${he ? "יציאה" : "Check-out"} ${cout}\n${app}`)];
    // Owner (Hungarian): no guest price, email or phone.
    const { data: ru } = await db.from("rentals").select("name_hu,name_en,provider_id").eq("slug", bk.rental_slug).maybeSingle();
    const { data: pv } = ru ? await db.from("providers").select("email,phone").eq("id", ru.provider_id).maybeSingle() : { data: null };
    const oTo = isTest(bk.guest_name) ? AVIEL : String(pv?.email ?? "").trim();
    if (oTo) {
      const [oh, ot] = ownerMail("Visszaigazolt foglalás", "A foglalás végleges, a vendég kifizette. A részletek:", [
        ["Vendég", await first(bk.guest_name)], ["Szállás", ru?.name_hu || ru?.name_en || bk.rental_slug], ["Érkezés", `${d(bk.check_in)} (${cin}-tól)`], ["Távozás", `${d(bk.check_out)} (${cout}-ig)`],
        ["Éjszakák", String(n)], ["Vendégek", String(bk.guests)], ["Foglalási szám", "#" + bk.ref],
        ...(Number(bk.owner_price) ? [["A te díjad (készpénzben, érkezéskor)", `${Number(bk.owner_price).toLocaleString("hu-HU")} Ft`] as [string, string]] : [])], String(pv?.phone ?? ""), await codeOf(ru?.provider_id));
      owner = { to: oTo, subject: `${isTest(bk.guest_name) ? "[TEST → owner] " : ""}Visszaigazolt foglalás #${bk.ref} – ${d(bk.check_in)}–${d(bk.check_out)}`, html: oh, text: ot, att: [...(await pdf(OWNER_PDF)), ics("apt-own-" + bk.ref, `🏠 Ozora Camp #${bk.ref} – ${await first(bk.guest_name)}`, bk.check_in, bk.check_out, "", `Érkezés ${cin} · Távozás ${cout}\n${SITE}/host.html`)] };
    } else ownerNote = "owner has no email";
    after = () => db.from("apt_bookings").update({ status: "confirmed", paid_at: bk.paid_at ?? now, paid_amount: amount, confirm_sent_at: now }).eq("id", id);
  } else return json({ error: "bad" }, 400);

  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to, subject, text, html, attachments: att });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `[copy] ${subject}`, text: `Sent to ${to}\n\n${text}`, html: `<p style="font-family:Arial">Sent to ${esc(to)}</p>${html}`, attachments: att });
  } catch (e) {
    console.error("mail failed", e);
    return json({ error: "mail" }, 500);
  }
  await after();
  // Owner email after the guest email went out. A failure here does not undo the guest confirmation.
  if (owner) {
    try {
      await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: owner.to, subject: owner.subject, text: owner.text, html: owner.html, attachments: owner.att });
      if (owner.to !== AVIEL) await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `[copy owner] ${owner.subject}`, text: `Sent to ${owner.to}\n\n${owner.text}`, html: `<p style="font-family:Arial">Sent to ${esc(owner.to)}</p>${owner.html}`, attachments: owner.att });
    } catch (e) { console.error("owner mail failed", e); ownerNote = "owner mail failed"; }
  }
  return json({ ok: true, to, owner: owner?.to ?? null, ownerNote });
});
