// Sends an email to the motorhome owner when a customer signs a contract.
// Secrets needed in Supabase: GMAIL_APP_PASSWORD, NOTIFY_SECRET.
import nodemailer from "npm:nodemailer@6.9.16";

const NOTIFY_SECRET = Deno.env.get("NOTIFY_SECRET") ?? "";
const GMAIL_USER = "ozora.camp1@gmail.com";
const GMAIL_PASS = Deno.env.get("GMAIL_APP_PASSWORD") ?? "";
const OWNER_EMAIL = "foglalas.lakoauto@gmail.com";

const AVIEL = "avielabulafia@gmail.com";
// Owner's own prices (from the signed owner contract) - never shown to customers.
const OWNER_DAY = 200, OWNER_CLEAN_GAS = 200, OWNER_LEG: Record<string, number> = { camp: 100, bud: 200, air: 200 };
const PLACE_HU: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapesti repülőtér" };
const PLACE_EN: Record<string, string> = { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" };
const TYPE_HU: Record<string, string> = { big: "Nagy lakóautó (6 fő)", small: "Kompakt lakóautó (3 fő)" };
const TYPE_EN: Record<string, string> = { big: "Large motorhome (6)", small: "Compact motorhome (3)" };

Deno.serve(async (req) => {
  if (!NOTIFY_SECRET || req.headers.get("x-notify-secret") !== NOTIFY_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const { record } = await req.json();
  const data = record.booking ?? {};
  const b = data.booking ?? {};
  const p = data.price ?? {};
  const days = Number(data.days) || Math.round((Date.parse(b.rd) - Date.parse(b.pd)) / 86400000) || 0;
  const tot = Number(p.tot) || 0, now = Number(p.now) || 0, later = Number(p.later) || 0;
  const oRent = days * OWNER_DAY, oDel = (OWNER_LEG[b.pl] ?? 0) + (OWNER_LEG[b.rl] ?? 0);
  const oTot = oRent + OWNER_CLEAN_GAS + oDel;
  const fromAviel = oTot - later;          // what Aviel transfers to the owner (negative = owner owes Aviel)
  const commission = tot - oTot;
  const test = String(record.signer_name ?? "").trim().toUpperCase().startsWith("TEST");
  const ownerTo = test ? AVIEL : OWNER_EMAIL, tag = test ? "[TEST → owner] " : "";

  const hu = [
    `Aláírt szerződés – foglalás #${record.ref}`, "",
    `Lakóautó: ${TYPE_HU[b.type] ?? b.type}`,
    `Átvétel: ${b.pd} – ${PLACE_HU[b.pl] ?? b.pl}`,
    `Visszaadás: ${b.rd} – ${PLACE_HU[b.rl] ?? b.rl}`,
    `Napok: ${days}`, `Személyek: ${b.ppl ?? ""}`, "",
    `Bérlő: ${record.signer_name}`,
    `Második sofőr: ${record.driver2 ?? "-"}`, "",
    "A te összegeid:",
    `Bérleti díj: ${days} nap × ${OWNER_DAY} € = ${oRent} €`,
    `Takarítás + gáz/WC: ${OWNER_CLEAN_GAS} €`,
    `Szállítás: ${oDel} €`,
    `Összesen neked: ${oTot} €`, "",
    `Átvételkor a bérlőtől készpénzben: ${later} €`,
    fromAviel >= 0 ? `Az Ozora Camp utal neked: ${fromAviel} €` : `Te utalsz az Ozora Campnek: ${-fromAviel} €`,
    `Kaució átvételkor (készpénz, visszajár): 1500 €`, "",
    "Köszönöm! Aviel – Ozora Camp",
  ].join("\n");

  const en = [
    `Signed contract #${record.ref}`, "",
    `Motorhome: ${TYPE_EN[b.type] ?? b.type}`,
    `Pickup: ${b.pd} at ${PLACE_EN[b.pl] ?? b.pl}`, `Return: ${b.rd} at ${PLACE_EN[b.rl] ?? b.rl}`,
    `Days: ${days}`, `People: ${b.ppl ?? ""}`, "",
    `Customer: ${record.signer_name}`, `Phone: ${record.phone}`, `Email: ${record.email ?? "-"}`, `Second driver: ${record.driver2 ?? "-"}`, "",
    "CUSTOMER", `Total price: EUR ${tot}`, `Paid to you at booking: EUR ${now}`, `Balance in cash to owner at pickup: EUR ${later}`, "",
    "OWNER", `Owner total: EUR ${oTot} (rent ${oRent} + cleaning/gas ${OWNER_CLEAN_GAS} + delivery ${oDel})`,
    fromAviel >= 0 ? `You transfer to owner: EUR ${fromAviel}` : `Owner transfers to you: EUR ${-fromAviel}`, "",
    `YOUR COMMISSION: EUR ${commission}`, "",
    "The owner's email shows only his own amounts.",
  ].join("\n");

  const mailer = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: GMAIL_USER, pass: GMAIL_PASS } });
  try {
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: ownerTo, subject: `${tag}Aláírt szerződés #${record.ref} – Ozora Camp`, text: hu });
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: `Signed contract #${record.ref}: ${record.signer_name} – commission EUR ${commission}`, text: en });
  } catch (e) {
    console.error("mail failed", e);
    return new Response("mail failed", { status: 500 });
  }
  return new Response("ok");
});
