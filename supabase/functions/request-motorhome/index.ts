// Receives a motorhome booking request from the website and emails it to the owner and to Aviel.
// Uses the same Gmail sender as notify-contract (secret: GMAIL_APP_PASSWORD).
// Deploy with "Verify JWT" turned OFF, because the public website calls it.
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const RECIPIENTS = ["foglalas.lakoauto@gmail.com", "avielabulafia@gmail.com"];

const PLACE: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" };
const TYPE: Record<string, string> = { big: "Large motorhome (6)", small: "Compact motorhome (3)" };

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "content-type, apikey, authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const str = (v: unknown, max = 300) => (typeof v === "string" ? v.trim().slice(0, max) : "");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return new Response("method not allowed", { status: 405, headers: CORS });

  let d: Record<string, unknown>;
  try {
    d = await req.json();
  } catch {
    return new Response("bad request", { status: 400, headers: CORS });
  }

  const name = str(d.name, 120);
  const phone = str(d.phone, 40);
  const email = str(d.email, 120);
  const note = str(d.note, 1000);
  const type = str(d.type, 10);
  const pl = str(d.pl, 10);
  const rl = str(d.rl, 10);
  const pd = str(d.pd, 20);
  const rd = str(d.rd, 20);
  const ppl = Number(d.ppl) || 0;

  if (!name || !phone || !TYPE[type] || !PLACE[pl] || !PLACE[rl] || !pd || !rd || ppl < 1) {
    return new Response("missing fields", { status: 400, headers: CORS });
  }

  const lines = [
    "New motorhome booking request from the website",
    "",
    `Motorhome: ${TYPE[type]}`,
    `Pickup: ${pd} at ${PLACE[pl]}`,
    `Return: ${rd} at ${PLACE[rl]}`,
    `Days: ${d.days ?? ""}`,
    `People: ${ppl}`,
    "",
    `Name: ${name}`,
    `Phone: ${phone}`,
    `Email: ${email || "-"}`,
    `Notes: ${note || "-"}`,
    "",
    `Total: EUR ${d.tot ?? ""}`,
    `Payment: ${d.full ? "full amount upfront" : "50% upfront"}`,
    `Paid at booking: EUR ${d.now ?? ""}`,
    `Balance at pickup (to owner): EUR ${d.later ?? ""}`,
    "",
    "This is a request, not a confirmed booking. Confirm with the customer and the owner.",
  ].join("\n");

  const client = new SMTPClient({
    connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: GMAIL_USER, password: GMAIL_PASS } },
  });
  try {
    await client.send({
      from: GMAIL_USER,
      to: RECIPIENTS,
      subject: `Motorhome request: ${name} (${pd} to ${rd})`,
      content: lines,
    });
  } catch {
    return new Response("send failed", { status: 500, headers: CORS });
  } finally {
    await client.close();
  }
  return new Response("ok", { headers: CORS });
});
