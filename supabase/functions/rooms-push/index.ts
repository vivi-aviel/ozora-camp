// Ozora Camp rooms app: sends push notifications when orders, messages or emergencies change.
// Called by the database (see supabase/rooms_push.sql). Deploy with "Verify JWT" turned OFF.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:ozoracamp.app@gmail.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const HOOK = Deno.env.get("HOOK_SECRET")!;

// staff texts are Hungarian (Katalin); guest texts follow the guest's language
const KIND_HU: Record<string, string> = { menu: "Étel és ital", laundry: "Mosás", room: "Szobába", checkout: "Kijelentkezés", interest: "Érdeklődés", emergency: "VÉSZHELYZET" };
const EMERG_HU: Record<string, string> = { key: "Elveszett kulcs / nem tud bejutni", urgent: "Sürgős segítség" };
const ROOM_HU: Record<string, string> = { toilet_paper: "WC-papír", towels: "Törölköző", blanket: "Plusz takaró", sheets: "Ágyneműcsere", cleaning: "Szobatakarítás", other: "Egyéb" };
const STATUS: Record<string, Record<string, string>> = {
  in_progress: { he: "בטיפול", en: "In progress", es: "En curso", hu: "Folyamatban" },
  ready: { he: "מוכן ✓", en: "Ready ✓", es: "Listo ✓", hu: "Kész ✓" },
  cancelled: { he: "בוטל", en: "Cancelled", es: "Cancelado", hu: "Lemondva" },
  out_of_stock: { he: "אזל במלאי", en: "Out of stock", es: "Agotado", hu: "Elfogyott" },
};
const YOUR_ORDER: Record<string, string> = { he: "ההזמנה שלכם: {s}", en: "Your order: {s}", es: "Tu pedido: {s}", hu: "A rendelésed: {s}" };

const unitLabel = (id: string) => {
  const n = (id || "").replace(/\D/g, "");
  return id?.startsWith("c") ? `${n}. lakókocsi` : `${n}. szoba`;
};
const pick = (o: any, lang: string) => (o && (o[lang] || o.en || o.he)) || "";
const itemsText = (items: any[]) =>
  (items || []).filter((i) => !i.out).map((i) => {
    const name = i.key ? ROOM_HU[i.key] : (i.hu || i.en || i.he || "");
    const opts = (i.opts || []).map((o: any) => o.hu || o.en || o.he).filter(Boolean);
    return `${name}${opts.length ? " (" + opts.join(", ") + ")" : ""}${i.qty > 1 ? " × " + i.qty : ""}`;
  }).join(", ");

const short = (e: string) => (e || "").slice(0, 60) + "…";
async function staffSubs() {
  const { data, error } = await sb.from("push_subscriptions").select("*").eq("role", "staff");
  console.log("[push] staff subs:", data?.length ?? 0, error ? "DB ERROR " + JSON.stringify(error) : "");
  (data ?? []).forEach((s: any) => console.log("[push]   staff endpoint", short(s.endpoint)));
  return data ?? [];
}
async function guestSubs(stayId: string) {
  const { data, error } = await sb.from("push_subscriptions").select("*").eq("role", "guest").eq("stay_id", stayId);
  console.log("[push] guest subs for stay", stayId, ":", data?.length ?? 0, error ? "DB ERROR " + JSON.stringify(error) : "");
  (data ?? []).forEach((s: any) => console.log("[push]   guest endpoint", short(s.endpoint)));
  return data ?? [];
}
async function send(subs: any[], build: (lang: string) => any) {
  await Promise.all(subs.map(async (s) => {
    try {
      const payload = build(s.lang || "he");
      if (!payload) return;
      const body = JSON.stringify(payload);
      const res = await webpush.sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        body,
        { TTL: 86400, urgency: "high" },
      );
      console.log("[push] SENT", res?.statusCode, JSON.stringify(res?.body ?? ""), "bytes", body.length, short(s.endpoint));
    } catch (e: any) {
      console.error("[push] FAILED", e?.statusCode, JSON.stringify(e?.body ?? ""), String(e?.message ?? e), short(s.endpoint));
      // device no longer accepts notifications: forget it
      if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
}

Deno.serve(async (req) => {
  if (req.headers.get("x-hook-secret") !== HOOK) return new Response("forbidden", { status: 403 });
  const { table, op, record } = await req.json();
  console.log("[push] event", table, op, "sender", record?.sender, "kind", record?.kind, "vapid pub starts", (Deno.env.get("VAPID_PUBLIC_KEY") || "MISSING").slice(0, 12));

  if (table === "room_orders" && op === "INSERT") {
    const unit = unitLabel(record.unit_id);
    if (record.kind === "emergency") {
      await send(await staffSubs(), () => ({ title: `🚨 VÉSZHELYZET · ${unit}`, body: EMERG_HU[record.subtype] || EMERG_HU.urgent, urgent: true, tag: "em", url: "./staff.html" }));
    } else {
      const body = record.kind === "menu" ? itemsText(record.items) : record.kind === "room" ? itemsText(record.items) : (KIND_HU[record.kind] || "");
      const note = record.note ? ` · ${record.note}` : "";
      await send(await staffSubs(), () => ({ title: `🔔 ${unit} · ${KIND_HU[record.kind] || ""}`, body: body + note, tag: "o" + record.id, url: "./staff.html" }));
    }
  } else if (table === "room_orders" && op === "UPDATE") {
    if (record.kind === "emergency" || !STATUS[record.status]) return new Response("ok");
    await send(await guestSubs(record.stay_id), (lang) => ({
      title: "Ozora Camp",
      body: (YOUR_ORDER[lang] || YOUR_ORDER.en).replace("{s}", pick(STATUS[record.status], lang)),
      tag: "st" + record.id + record.status,
      url: "./room.html",
    }));
  } else if (table === "room_messages" && op === "INSERT") {
    if (record.sender === "guest") {
      const unit = unitLabel(record.unit_id);
      await send(await staffSubs(), () => ({ title: `💬 ${unit}`, body: record.tr?.hu || record.body, tag: "m" + record.id, url: "./staff.html" }));
    } else {
      await send(await guestSubs(record.stay_id), (lang) => ({
        title: "Ozora Camp",
        body: record.tr?.[lang] || record.body,
        tag: "m" + record.id,
        url: "./room.html",
      }));
    }
  }
  return new Response("ok");
});
