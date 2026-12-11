// Sends an email to the motorhome owner when a customer signs a contract.
// Secrets needed in Supabase: GMAIL_APP_PASSWORD, NOTIFY_SECRET.
import { SMTPClient } from "https://deno.land/x/denomailer@1.6.0/mod.ts";

const NOTIFY_SECRET = Deno.env.get("NOTIFY_SECRET") ?? "";
const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const OWNER_EMAIL = "foglalas.lakoauto@gmail.com";

const PLACE: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" };
const TYPE: Record<string, string> = { big: "Large motorhome (6)", small: "Compact motorhome (3)" };

Deno.serve(async (req) => {
  if (!NOTIFY_SECRET || req.headers.get("x-notify-secret") !== NOTIFY_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const { record } = await req.json();
  const data = record.booking ?? {};
  const b = data.booking ?? {};
  const p = data.price ?? {};
  const lines = [
    `Signed contract, booking ${record.ref}`,
    "",
    `Motorhome: ${TYPE[b.type] ?? b.type}`,
    `Pickup: ${b.pd} at ${PLACE[b.pl] ?? b.pl}`,
    `Return: ${b.rd} at ${PLACE[b.rl] ?? b.rl}`,
    `Days: ${data.days ?? ""}`,
    `People: ${b.ppl ?? ""}`,
    "",
    `Customer: ${record.signer_name}`,
    `Phone: ${record.phone}`,
    `Email: ${record.email ?? "-"}`,
    `Second driver: ${record.driver2 ?? "-"}`,
    "",
    `Total: EUR ${p.tot ?? ""}`,
    `Paid to Ozora Camp at booking: EUR ${p.now ?? ""}`,
    `To you at pickup (balance): EUR ${p.later ?? ""}`,
    `Deposit at pickup (refundable): EUR 1500`,
    "",
    "Please check the signed contract in the Ozora Camp admin.",
  ].join("\n");

  const client = new SMTPClient({
    connection: { hostname: "smtp.gmail.com", port: 465, tls: true, auth: { username: GMAIL_USER, password: GMAIL_PASS } },
  });
  try {
    await client.send({ from: GMAIL_USER, to: OWNER_EMAIL, subject: `Signed contract ${record.ref} - Ozora Camp`, content: lines });
  } finally {
    await client.close();
  }
  return new Response("ok");
});
