// Sends an email to the motorhome owner when a customer signs a contract.
// Secrets needed in Supabase: GMAIL_APP_PASSWORD, NOTIFY_SECRET.
import nodemailer from "npm:nodemailer@6.9.16";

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

  const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: OWNER_EMAIL, subject: `Signed contract ${record.ref} - Ozora Camp`, text: lines });
  } catch (e) {
    console.error("mail failed", e);
    return new Response("mail failed", { status: 500 });
  }
  return new Response("ok");
});
