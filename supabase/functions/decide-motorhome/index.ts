// Owner's decision on a motorhome request (page rv-decide.html).
// action "get": returns the request summary. action "decide": approve/decline with an optional note.
// On approve: emails the customer the contract link to sign; on decline: emails the customer. Aviel gets a copy.
// Secrets: GMAIL_APP_PASSWORD. Deploy with "Verify JWT" OFF.
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "jsr:@supabase/supabase-js@2";

const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const AVIEL = "avielabulafia@gmail.com";
const SITE = "https://vivi-aviel.github.io/ozora-camp";
function serverKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
    const k = keys.default ?? Object.values(keys)[0];
    if (typeof k === "string" && k) return k;
  } catch { /* fall back */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), { auth: { persistSession: false } });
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
  const summary = { ref: row.ref, status: row.status, type: r.type, pd: r.pd, rd: r.rd, pl: r.pl, rl: r.rl, ppl: r.ppl, days: r.days, name: r.name };
  if (b.action === "get") return json(summary);
  if (b.action !== "decide") return json({ error: "bad" }, 400);
  if (row.status !== "new") return json({ error: "done", status: row.status }, 409);

  const approve = b.decision === "approve";
  const note = typeof b.note === "string" ? b.note.trim().slice(0, 1000) : "";
  const status = approve ? "approved" : "declined";
  await db.from("rv_requests").update({ status, owner_note: note || null, decided_at: new Date().toISOString() }).eq("id", id);

  const q = new URLSearchParams({ r: row.ref, t: r.type, pd: r.pd, rd: r.rd, pl: r.pl, rl: r.rl, n: String(r.ppl), nm: r.name });
  if (r.full) q.set("f", "1");
  const link = `${SITE}/rv-contract.html?${q}`;
  const he = r.lang === "he";
  let subject: string, content: string;
  if (approve) {
    subject = he ? `הקרוואן פנוי – חתימה על ההסכמים (#${row.ref})` : `Your motorhome is available – please sign (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `בעל הקרוואן אישר את הבקשה שלך: ${r.pd} עד ${r.rd}.`, "", "השלב הבא: לקרוא ולחתום על שני ההסכמים בקישור הזה:", link, "", "אחרי החתימה נשלח לך את פרטי התשלום. הקרוואן משוריין רק אחרי שהתשלום מתקבל.", "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `The owner approved your request: ${r.pd} to ${r.rd}.`, "", "Next step: read and sign both agreements here:", link, "", "After signing we will send you the payment details. The motorhome is reserved only once payment is received.", "", "Ozora Camp"].join("\n");
  } else {
    subject = he ? `הקרוואן לא פנוי בתאריכים שביקשת (#${row.ref})` : `Motorhome not available for your dates (#${row.ref})`;
    content = he
      ? [`שלום ${r.name},`, "", `לצערנו הקרוואן לא פנוי בתאריכים ${r.pd} עד ${r.rd}.`, "אפשר לשלוח בקשה לתאריכים אחרים או לקרוואן השני באתר:", `${SITE}/motorhomes.html`, "", "Ozora Camp"].join("\n")
      : [`Hello ${r.name},`, "", `Unfortunately the motorhome is not available from ${r.pd} to ${r.rd}.`, "You can send a request for other dates or the other motorhome on our website:", `${SITE}/motorhomes.html`, "", "Ozora Camp"].join("\n");
  }
  const copy = [`Owner ${approve ? "APPROVED" : "DECLINED"} request #${row.ref} (${r.name}, ${r.pd} to ${r.rd}).`, `Owner note: ${note || "-"}`, "", approve ? `Contract link sent to ${r.email}:\n${link}` : `Customer ${r.email} was told it is not available.`].join("\n");

  const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: r.email, subject, text: content });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `Owner ${status}: #${row.ref} ${r.name}`, text: copy });
  } catch (e) {
    console.error("mail failed", e);
    await db.from("rv_requests").update({ status: "new", decided_at: null }).eq("id", id);
    return json({ error: "mail" }, 500);
  }
  return json({ ok: true, status });
});
