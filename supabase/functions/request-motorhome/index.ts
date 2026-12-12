// Website motorhome request: saves it, emails the owner (Hungarian, with a decision link) and Aviel.
// Secrets: GMAIL_APP_PASSWORD. Deploy with "Verify JWT" OFF.
import nodemailer from "npm:nodemailer@6.9.16";
import { createClient } from "jsr:@supabase/supabase-js@2";

const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const OWNER = "foglalas.lakoauto@gmail.com";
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

const PLACE_HU: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapesti repülőtér" };
const PLACE_EN: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" };
const TYPE_HU: Record<string, string> = { big: "Nagy lakóautó (6 fő)", small: "Kompakt lakóautó (3 fő)" };
const TYPE_EN: Record<string, string> = { big: "Large motorhome (6)", small: "Compact motorhome (3)" };
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const rnd = (n: number, abc: string) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => abc[b % abc.length]).join("");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: CORS });
  let d: Record<string, unknown>;
  try { d = await req.json(); } catch { return new Response("bad request", { status: 400, headers: CORS }); }

  const r = {
    type: str(d.type, 10), ppl: Number(d.ppl) || 0, pl: str(d.pl, 10), rl: str(d.rl, 10), pd: str(d.pd, 20), rd: str(d.rd, 20),
    days: Number(d.days) || 0, tot: Number(d.tot) || 0, now: Number(d.now) || 0, later: Number(d.later) || 0, full: !!d.full,
    name: str(d.name, 120), phone: str(d.phone, 40), email: str(d.email, 120), note: str(d.note, 1000), lang: d.lang === "he" ? "he" : "en",
  };
  if (!r.name || !r.phone || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.email) || !TYPE_EN[r.type] || !PLACE_EN[r.pl] || !PLACE_EN[r.rl] ||
      !/^\d{4}-\d{2}-\d{2}$/.test(r.pd) || !/^\d{4}-\d{2}-\d{2}$/.test(r.rd) || r.ppl < 1) {
    console.error("missing fields", JSON.stringify({ ...r, phone: !!r.phone, email: !!r.email }));
    return new Response("missing fields", { status: 400, headers: CORS });
  }

  const ref = rnd(8, "ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
  const token = rnd(32, "abcdefghijklmnopqrstuvwxyz0123456789");
  const { data: row, error } = await db.from("rv_requests").insert({ ref, token, data: r }).select("id").single();
  if (error || !row) { console.error("save failed", error); return new Response("save failed", { status: 500, headers: CORS }); }
  const test = r.name.toUpperCase().startsWith("TEST");
  const ownerTo = test ? AVIEL : OWNER, tag = test ? "[TEST → owner] " : "";
  const decide = `${SITE}/rv-decide.html?id=${row.id}&k=${token}`;

  const hu = [
    `Új lakóautó foglalási kérés (#${ref})`, "",
    `Lakóautó: ${TYPE_HU[r.type]}`,
    `Átvétel: ${r.pd} – ${PLACE_HU[r.pl]}`,
    `Visszaadás: ${r.rd} – ${PLACE_HU[r.rl]}`,
    `Napok: ${r.days}`, `Személyek: ${r.ppl}`, "",
    `Bérlő: ${r.name}`, "",
    `Kérlek, jelezd, hogy szabad-e a lakóautó ezekre a napokra:`,
    decide, "",
    `(Ezen a linken jóváhagyhatod vagy elutasíthatod a kérést, és megjegyzést is írhatsz.)`,
    "", "Köszönöm! Aviel – Ozora Camp",
  ].join("\n");
  const en = [
    `New motorhome request #${ref}`, "",
    `Motorhome: ${TYPE_EN[r.type]}`, `Pickup: ${r.pd} at ${PLACE_EN[r.pl]}`, `Return: ${r.rd} at ${PLACE_EN[r.rl]}`,
    `Days: ${r.days}`, `People: ${r.ppl}`, "",
    `Name: ${r.name}`, `Phone: ${r.phone}`, `Email: ${r.email}`, `Notes: ${r.note || "-"}`, `Language: ${r.lang}`, "",
    `Total: EUR ${r.tot}`, `Payment: ${r.full ? "full amount upfront" : "50% upfront"}`, `Paid at booking: EUR ${r.now}`, `Balance at pickup (to owner): EUR ${r.later}`, "",
    `Waiting for the owner's decision. Decision page: ${decide}`,
  ].join("\n");

  const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: ownerTo, subject: `${tag}Foglalási kérés #${ref}: ${r.pd} – ${r.rd}`, text: hu });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `Motorhome request #${ref}: ${r.name} (${r.pd} to ${r.rd})`, text: en });
  } catch (e) {
    console.error("send failed", e);
    return new Response("send failed", { status: 500, headers: CORS });
  }
  return new Response("ok", { headers: CORS });
});
