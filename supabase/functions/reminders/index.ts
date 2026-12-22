// Hourly reminders (run by pg_cron):
//  - owner has not answered a motorhome request for 24h  -> email the owner again (his language) + push Aviel
//  - customer approved 24h ago but has not signed         -> email the customer again + push Aviel
//  - contract signed 48h ago but payment not marked paid  -> push Aviel
// Each reminder is sent once (reminded_* columns). Secrets: GMAIL_APP_PASSWORD, VAPID_*. Deploy with "Verify JWT" OFF.
import nodemailer from "npm:nodemailer@6.9.16";
import webpush from "npm:web-push@3.6.7";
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
const send = (to: string, subject: string, text: string) => mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to, subject, text });
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:ozoracamp.app@gmail.com", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);
const SITE = "https://vivi-aviel.github.io/ozora-camp";
const H = 3600000;
const d = (s: string) => (s || "").slice(8, 10) + "." + (s || "").slice(5, 7);
const isTest = (n: unknown) => String(n ?? "").trim().toUpperCase().startsWith("TEST");

async function pushAviel(title: string, body: string, tag: string) {
  const { data: subs } = await db.from("push_subscriptions").select("*").eq("role", "admin");
  await Promise.all((subs ?? []).map(async (s: any) => {
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify({ title, body, tag, url: "./admin/#requests" }), { TTL: 86400 }); }
    catch (e: any) { if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint); }
  }));
}
const OWNER_TXT: Record<string, (n: string, a: string, b: string, link: string) => [string, string]> = {
  hu: (n, a, b, link) => [`Emlékeztető: foglalási kérés ${a} – ${b}`, `Szia!\n\nMég nem jelezted, hogy szabad-e a lakóautó ezekre a napokra: ${a} – ${b} (bérlő: ${n}).\nKérlek, válaszolj itt:\n${link}\n\nKöszönöm! Aviel – Ozora Camp`],
  en: (n, a, b, link) => [`Reminder: booking request ${a} – ${b}`, `Hi,\n\nYou have not yet answered whether the unit is available for ${a} – ${b} (guest: ${n}).\nPlease reply here:\n${link}\n\nThank you! Aviel – Ozora Camp`],
  he: (n, a, b, link) => [`תזכורת: בקשת הזמנה ${a} – ${b}`, `היי,\n\nעוד לא אישרת אם היחידה פנויה בתאריכים ${a} – ${b} (לקוח: ${n}).\nאפשר לענות כאן:\n${link}\n\nתודה! אביאל – Ozora Camp`],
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
Deno.serve(async () => {
  const now = Date.now(), done: string[] = [];

  // 1. owner has not decided in 24h
  const { data: waiting } = await db.from("rv_requests").select("*").eq("status", "new").is("reminded_owner_at", null);
  for (const r of waiting ?? []) {
    if (now - Date.parse(r.created_at) < 24 * H) continue;
    const x = r.data ?? {};
    const { data: unit } = await db.from("rentals").select("provider_id").eq("slug", x.type).maybeSingle();
    const { data: prov } = unit ? await db.from("providers").select("email,lang,name").eq("id", unit.provider_id).maybeSingle() : { data: null };
    const link = `${SITE}/rv-decide.html?id=${r.id}&k=${r.token}`;
    if (prov) {
      const [subj, text] = (OWNER_TXT[prov.lang] ?? OWNER_TXT.en)(await first(x.name), d(x.pd), d(x.rd), link);
      try { await send(isTest(x.name) ? "avielabulafia@gmail.com" : prov.email, subj, text); } catch (e) { console.error("owner reminder mail", e); continue; }
    }
    await pushAviel("הבעלים עוד לא ענה (24 שעות)", `${x.name} · ${d(x.pd)}–${d(x.rd)} · נשלחה לו תזכורת`, "ro" + r.id);
    await db.from("rv_requests").update({ reminded_owner_at: new Date().toISOString() }).eq("id", r.id);
    done.push("owner:" + r.ref);
  }

  // 2. approved 24h ago, no signed contract yet
  const { data: approved } = await db.from("rv_requests").select("*").eq("status", "approved").is("reminded_customer_at", null);
  for (const r of approved ?? []) {
    if (!r.decided_at || now - Date.parse(r.decided_at) < 24 * H) continue;
    const { count } = await db.from("rv_contracts").select("id", { count: "exact", head: true }).eq("ref", r.ref);
    if (count) { await db.from("rv_requests").update({ reminded_customer_at: new Date().toISOString() }).eq("id", r.id); continue; }
    const x = r.data ?? {}, he = x.lang === "he";
    const q = new URLSearchParams({ r: r.ref, t: x.type, pd: x.pd, rd: x.rd, pl: x.pl, rl: x.rl, n: String(x.ppl), nm: x.name });
    if (Number(x.days) > 0) q.set("dn", String(x.days));   // inclusive day count, same as the first contract link
    if (x.pt) q.set("pt", x.pt); if (x.rt) q.set("rtm", x.rt); if (x.fl) q.set("fl", x.fl);
    if (x.full) q.set("f", "1");
    const link = `${SITE}/rv-contract.html?${q}`;
    const subj = he ? `תזכורת: חתימה על ההסכמים (#${r.ref})` : `Reminder: please sign your agreement (#${r.ref})`;
    const text = he
      ? `שלום ${x.name},\n\nהקרוואן שמור עבורך לתאריכים ${d(x.pd)}–${d(x.rd)}, אבל עוד לא חתמת על ההסכמים.\nכדי לסגור את ההזמנה, נא לחתום כאן:\n${link}\n\nשאלות? וואטסאפ: +972 52-682-1668\n\nOzora Camp`
      : `Hello ${x.name},\n\nThe motorhome is held for you for ${d(x.pd)}–${d(x.rd)}, but the agreement is not signed yet.\nTo complete your booking, please sign here:\n${link}\n\nQuestions? WhatsApp: +972 52-682-1668\n\nOzora Camp`;
    try { if (x.email) await send(x.email, subj, text); } catch (e) { console.error("customer reminder mail", e); continue; }
    await pushAviel("הלקוח עוד לא חתם (24 שעות)", `${x.name} · ${d(x.pd)}–${d(x.rd)} · נשלחה לו תזכורת`, "rc" + r.id);
    await db.from("rv_requests").update({ reminded_customer_at: new Date().toISOString() }).eq("id", r.id);
    done.push("customer:" + r.ref);
  }

  // 3. signed 48h ago, payment not marked as paid
  const { data: unpaid } = await db.from("rv_contracts").select("id,ref,signer_name,booking,signed_at").is("paid_at", null).is("reminded_unpaid_at", null);
  for (const c of unpaid ?? []) {
    if (now - Date.parse(c.signed_at) < 48 * H) continue;
    const b = c.booking?.booking ?? {};
    await pushAviel("חוזה חתום בלי תשלום (48 שעות)", `${c.signer_name} · ${d(b.pd)}–${d(b.rd)} · לבדוק אם התשלום התקבל`, "ru" + c.id);
    await db.from("rv_contracts").update({ reminded_unpaid_at: new Date().toISOString() }).eq("id", c.id);
    done.push("unpaid:" + c.ref);
  }
  return new Response(JSON.stringify({ done }), { headers: { "Content-Type": "application/json" } });
});
