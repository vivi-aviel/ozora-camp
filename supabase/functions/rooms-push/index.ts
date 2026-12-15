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
const KIND_HU: Record<string, string> = { menu: "Étel és ital", laundry: "Mosás", room: "Szobába", checkout: "Kijelentkezés", interest: "Érdeklődés", emergency: "VÉSZHELYZET", task: "Feladat" };
const EMERG_HU: Record<string, string> = { key: "Elveszett kulcs / nem tud bejutni", urgent: "Sürgős segítség" };
const ROOM_HU: Record<string, string> = { toilet_paper: "WC-papír", towels: "Törölköző", blanket: "Plusz takaró", sheets: "Ágyneműcsere", cleaning: "Szobatakarítás", other: "Egyéb", kitchen: "Közös konyha takarítása", hallway: "Folyosó takarítása", worker: "Küldj ide egy munkást", call: "Hívj fel most" };
const STATUS: Record<string, Record<string, string>> = {
  in_progress: { he: "בטיפול", en: "In progress", es: "En curso", hu: "Folyamatban" },
  ready: { he: "מוכן ✓", en: "Ready ✓", es: "Listo ✓", hu: "Kész ✓" },
  cancelled: { he: "בוטל", en: "Cancelled", es: "Cancelado", hu: "Lemondva" },
  out_of_stock: { he: "אזל במלאי", en: "Out of stock", es: "Agotado", hu: "Elfogyott" },
};
const YOUR_ORDER: Record<string, string> = { he: "ההזמנה שלכם: {s}", en: "Your order: {s}", es: "Tu pedido: {s}", hu: "A rendelésed: {s}" };

const unitLabel = (id: string) => {
  if (id === "av") return "Aviel";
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
// ---------- Aviel (admin): Hebrew, only what needs him ----------
const EMERG_HE: Record<string, string> = { key: "איבד מפתח / לא יכול להיכנס", urgent: "מקרה חירום" };
const ROOM_HE: Record<string, string> = { toilet_paper: "נייר טואלט", towels: "מגבות", blanket: "שמיכה נוספת", sheets: "החלפת מצעים", cleaning: "ניקוי חדר", other: "אחר", kitchen: "ניקוי המטבח המשותף", hallway: "ניקוי המסדרון", worker: "לשלוח אליי עובד", call: "תתקשרי אליי" };
const KIND_HE: Record<string, string> = { menu: "אוכל ושתייה", laundry: "כביסה", room: "לחדר", checkout: "צ׳ק־אאוט", interest: "התעניינות", emergency: "חירום", task: "משימה" };
const unitHe = (id: string) => { if (id === "av") return "אביאל (פרטי)"; const n = (id || "").replace(/\D/g, ""); return id?.startsWith("c") ? `קרוואן ${n}` : `חדר ${n}`; };
const itemsHe = (items: any[]) => (items || []).filter((i) => !i.out).map((i) => `${i.key ? ROOM_HE[i.key] : (i.he || i.en || "")}${i.qty > 1 ? " × " + i.qty : ""}`).join(", ");
const orderHe = (o: any) => (o.kind === "menu" || o.kind === "room" || o.kind === "task") ? itemsHe(o.items) : (KIND_HE[o.kind] || "");
async function adminSubs() {
  const { data, error } = await sb.from("push_subscriptions").select("*").eq("role", "admin");
  console.log("[push] admin subs:", data?.length ?? 0, error ? "DB ERROR " + JSON.stringify(error) : "");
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
      await send(await adminSubs(), () => ({ title: `🚨 חירום · ${unitHe(record.unit_id)}`, body: EMERG_HE[record.subtype] || EMERG_HE.urgent, urgent: true, tag: "aem" + record.id, url: "./admin/rooms.html" }));
    } else if (record.kind === "task" && (record.items || []).some((i: any) => i.key === "call")) {
      await send(await staffSubs(), () => ({ title: "📞 Aviel: hívj fel most!", body: "Aviel kéri, hogy azonnal hívd fel.", urgent: true, tag: "call" + record.id, url: "./staff.html" }));
    } else {
      const body = record.kind === "menu" ? itemsText(record.items) : (record.kind === "room" || record.kind === "task") ? itemsText(record.items) : (KIND_HU[record.kind] || "");
      const note = record.note ? ` · ${record.note_tr?.hu || record.note}` : "";
      await send(await staffSubs(), () => ({ title: `🔔 ${unit} · ${KIND_HU[record.kind] || ""}`, body: body + note, tag: "o" + record.id, url: "./staff.html" }));
      if (record.kind === "checkout") await send(await adminSubs(), () => ({ title: `🧾 בקשת צ׳ק־אאוט · ${unitHe(record.unit_id)}`, body: "האורחים ביקשו לסגור חשבון", tag: "aco" + record.id, url: "./admin/rooms.html" }));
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
  } else if (table === "room_guests" && op === "INSERT") {
    await send(await staffSubs(), () => ({ title: `👤 Új vendég · ${unitLabel(record.unit_id)}`, body: `${record.name || ""} · ${record.people || 1} fő · ${record.phone || ""}`, tag: "g" + record.id, url: "./staff.html" }));
    await send(await adminSubs(), () => ({ title: `👤 אורח חדש · ${unitHe(record.unit_id)}`, body: `${record.name || ""} · ${record.people || 1} · ${record.phone || ""}`, tag: "ag" + record.id, url: "./admin/rooms.html" }));
  } else if (table === "community_messages" && op === "INSERT" && record.sos) {
    // camp chat SOS: every other guest in the camp, Katalin and Aviel
    const SOS_T: Record<string, string> = { he: "🆘 מישהו במתחם צריך עזרה", en: "🆘 Someone at the camp needs help", es: "🆘 Alguien en el camping necesita ayuda", hu: "🆘 Valaki segítséget kér" };
    const { data: active } = await sb.from("room_stays").select("id").is("ended_at", null);
    const ids = (active ?? []).map((x: any) => x.id).filter((id: string) => id !== record.stay_id);
    const { data: gs, error } = ids.length ? await sb.from("push_subscriptions").select("*").eq("role", "guest").in("stay_id", ids) : { data: [], error: null };
    console.log("[push] sos guest subs:", gs?.length ?? 0, error ? "DB ERROR " + JSON.stringify(error) : "");
    await send(gs ?? [], (lang) => ({ title: SOS_T[lang] || SOS_T.en, body: `${record.name} · ${record.unit_id === "av" ? "Aviel" : (record.unit_id.startsWith("c") ? "🚐 " : "🛏 ") + record.unit_id.replace(/\D/g, "")}: ${record.tr?.[lang] || record.body}`, urgent: true, tag: "sos" + record.id, url: "./room.html#camp" }));
    await send(await staffSubs(), () => ({ title: `🆘 Segítséget kér · ${unitLabel(record.unit_id)}`, body: `${record.name}: ${record.tr?.hu || record.body}`, urgent: true, tag: "sos" + record.id, url: "./staff.html" }));
    await send(await adminSubs(), () => ({ title: `🆘 מבקש עזרה · ${unitHe(record.unit_id)}`, body: `${record.name}: ${record.tr?.he || record.body}`, urgent: true, tag: "asos" + record.id, url: "./admin/rooms.html" }));
  } else if (table === "push_events" && op === "INSERT") {
    const o = record.payload || {};
    if (record.kind === "late") await send(await adminSubs(), () => ({ title: `⏱ קטלין עוד לא ראתה · ${unitHe(o.unit_id)}`, body: `${orderHe(o)} · מחכה 15 דק׳`, tag: "al" + o.id, url: "./admin/rooms.html" }));
    const when = (iso: string) => new Date(iso).toLocaleString("hu-HU", { timeZone: "Europe/Budapest", weekday: "short", hour: "2-digit", minute: "2-digit" });
    const preBody = () => `${o.kind === "menu" || o.kind === "room" || o.kind === "task" ? itemsText(o.items) : (KIND_HU[o.kind] || "")} · ${when(o.scheduled_for)}`;
    if (record.kind === "pre_soon") await send(await staffSubs(), () => ({ title: `⏰ 1 óra múlva · ${unitLabel(o.unit_id)}`, body: preBody(), tag: "ps" + o.id, url: "./staff.html" }));
    if (record.kind === "pre_unseen") await send(await staffSubs(), () => ({ title: `⏰ Előrendelés – még nem láttad · ${unitLabel(o.unit_id)}`, body: preBody(), tag: "pu" + o.id, url: "./staff.html" }));
    if (record.kind === "em_repeat") await send(await staffSubs(), () => ({ title: `🚨 VÉSZHELYZET · ${unitLabel(o.unit_id)} – nyomd meg: Láttam (${o.n}/10)`, body: EMERG_HU[o.subtype] || EMERG_HU.urgent, urgent: true, tag: "em", url: "./staff.html" }));
    if (record.kind === "nudge") await send(await staffSubs(), () => ({ title: `🔔 Emlékeztető · ${unitLabel(o.unit_id)}`, body: `${o.kind === "menu" || o.kind === "room" || o.kind === "task" ? itemsText(o.items) : (KIND_HU[o.kind] || "")} – kérlek, nézd meg`, tag: "n" + o.id, url: "./staff.html" }));
    if (record.kind === "supply") {
      const SUP_HE: Record<string, string> = { toilet_paper: "נייר טואלט", towels: "מגבות", sheets: "מצעים", coffee: "קפה", soap: "סבון / שמפו", cleaning: "חומרי ניקוי", trash: "שקיות זבל", gas: "גז" };
      const items = (o.items || []).map((k: string) => SUP_HE[k] || k).join(", ");
      const note = o.note_he || o.note || "";
      await send(await adminSubs(), () => ({ title: "📦 קטלין: נגמר במלאי", body: [items, note].filter(Boolean).join(" · "), tag: "sup" + record.id, url: "./admin/rooms.html" }));
    }
    if (record.kind === "em_late") await send(await adminSubs(), () => ({ title: `🚨 קטלין לא אישרה חירום · ${unitHe(o.unit_id)}`, body: EMERG_HE[o.subtype] || EMERG_HE.urgent, urgent: true, tag: "ael" + o.id, url: "./admin/rooms.html" }));
  }
  return new Response("ok");
});
