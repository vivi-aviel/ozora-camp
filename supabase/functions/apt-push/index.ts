// Ozora Camp apartments app: push notifications for guests (apt.html), owners (host.html) and Aviel (admin/apts.html).
// Separate from rooms-push. Called by the database (supabase/apt_app.sql). Deploy with "Verify JWT" turned OFF.
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(
  Deno.env.get("VAPID_SUBJECT") ?? "mailto:ozoracamp.app@gmail.com",
  Deno.env.get("VAPID_PUBLIC_KEY")!,
  Deno.env.get("VAPID_PRIVATE_KEY")!,
);
const HOOK = Deno.env.get("HOOK_SECRET")!;

const ISSUE: Record<string, Record<string, string>> = {
  no_entry: { hu: "Nem tud bejutni / elveszett kulcs", he: "אין כניסה / מפתח אבד", en: "Can't get in / lost key", es: "No puedo entrar / llave perdida" },
  no_water: { hu: "Nincs víz", he: "אין מים", en: "No water", es: "No hay agua" },
  no_power: { hu: "Nincs áram", he: "אין חשמל", en: "No electricity", es: "No hay luz" },
  no_hot_water: { hu: "Nincs meleg víz", he: "אין מים חמים", en: "No hot water", es: "No hay agua caliente" },
  leak: { hu: "Szivárgás / beázás", he: "נזילה", en: "Leak", es: "Fuga de agua" },
  danger: { hu: "Veszély", he: "סכנה", en: "Danger", es: "Peligro" },
  other: { hu: "Egyéb hiba", he: "תקלה אחרת", en: "Other problem", es: "Otro problema" },
  emergency: { hu: "VÉSZHELYZET", he: "חירום", en: "EMERGENCY", es: "EMERGENCIA" },
  breakdown: { hu: "Műszaki hiba / nem indul", he: "תקלה ברכב", en: "Breakdown", es: "Avería" },
  flat_tire: { hu: "Defekt", he: "פנצ׳ר", en: "Flat tyre", es: "Pinchazo" },
  battery: { hu: "Akkumulátor", he: "מצבר", en: "Battery", es: "Batería" },
  gas: { hu: "Gáz", he: "גז", en: "Gas", es: "Gas" },
  accident: { hu: "Baleset", he: "תאונה", en: "Accident", es: "Accidente" },
};
const FIXED: Record<string, string> = { he: "בעל הבית סימן שהתקלה טופלה ✓", en: "The host marked the problem as fixed ✓", es: "El anfitrión marcó el problema como resuelto ✓", hu: "A házigazda megoldottnak jelölte ✓" };
const L = (o: Record<string, string>, lang: string) => o[lang] || o.en;
const ITEM: Record<string, Record<string, string>> = {
  towels: { hu: "Törölköző", he: "מגבות", en: "Towels", es: "Toallas" },
  toilet_paper: { hu: "WC-papír", he: "נייר טואלט", en: "Toilet paper", es: "Papel higiénico" },
  blanket: { hu: "Plusz takaró", he: "שמיכה נוספת", en: "Extra blanket", es: "Manta extra" },
  pillow: { hu: "Plusz párna", he: "כרית נוספת", en: "Extra pillow", es: "Almohada extra" },
  other: { hu: "Egyéb", he: "אחר", en: "Other", es: "Otro" },
};
const RST: Record<string, Record<string, string>> = {
  in_progress: { he: "בטיפול", en: "On the way", es: "En camino", hu: "Folyamatban" },
  ready: { he: "מוכן ✓", en: "Done ✓", es: "Listo ✓", hu: "Kész ✓" },
  cancelled: { he: "בוטל", en: "Cancelled", es: "Cancelado", hu: "Lemondva" },
};
const YOURS: Record<string, string> = { he: "הבקשה שלכם: {s}", en: "Your request: {s}", es: "Tu solicitud: {s}", hu: "A kérésed: {s}" };
const itemsOf = (items: any[], lang: string) => (items || []).map((i: any) => `${ITEM[i.key]?.[lang] || ITEM[i.key]?.en || i.key}${i.qty > 1 ? " × " + i.qty : ""}`).join(", ");
const whenHu = (iso: string) => new Date(iso).toLocaleString("hu-HU", { timeZone: "Europe/Budapest", weekday: "short", hour: "2-digit", minute: "2-digit" });
const SUP_HE: Record<string, string> = { toilet_paper: "נייר טואלט", towels: "מגבות", sheets: "מצעים", soap: "סבון / שמפו", cleaning: "חומרי ניקוי", trash: "שקיות זבל", gas: "גז", coffee: "קפה", bulbs: "נורות", batteries: "סוללות" };
const READY_HE: Record<string, string> = { cleaning: "ניקיון", hot_water: "מים חמים 24/7", ac: "מזגן", linen: "מצעים ומגבות", key: "מפתח / כניסה", tank: "מיכל דלק מלא", gas: "גז", papers: "מסמכים ברכב" };
const HO_STAGE: Record<string, Record<string, string>> = {
  pickup: { he: "איסוף הקרוואן", en: "motorhome pick-up", es: "recogida de la autocaravana", hu: "átvétel" },
  return: { he: "החזרת הקרוואן", en: "motorhome return", es: "devolución de la autocaravana", hu: "visszaadás" },
  checkin: { he: "הכניסה לדירה", en: "check-in", es: "la llegada", hu: "érkezés" },
};
const HO_T: Record<string, string> = { he: "📸 תמונות מצב · {s}", en: "📸 Condition photos · {s}", es: "📸 Fotos del estado · {s}", hu: "📸 Állapotfotók · {s}" };
const HO_B: Record<string, string> = { he: "בדקו את התמונות ואשרו שזה המצב.", en: "Please check the photos and confirm this is the state.", es: "Revisa las fotos y confirma que este es el estado.", hu: "Nézd meg a fotókat és erősítsd meg." };
const EXK: Record<string, Record<string, string>> = {
  food: { he: "🍽 הזמנת אוכל", en: "🍽 Food order", es: "🍽 Pedido de comida", hu: "🍽 Ételrendelés" },
  transport: { he: "🚕 הסעה", en: "🚕 Transport", es: "🚕 Transporte", hu: "🚕 Fuvar" },
};
const EXQ: Record<string, string> = { he: "פתחו את האפליקציה לאשר או לסרב.", en: "Open the app to accept or decline.", es: "Abre la app para aceptar o rechazar.", hu: "Nyisd meg az appot." };
const EXD: Record<string, string> = { he: "בוצע. לתשלום לבעל השירות: {p}", en: "Done. To pay the host: {p}", es: "Hecho. A pagar al anfitrión: {p}", hu: "Kész: {p}" };
const EXC: Record<string, string> = { he: "בעל השירות ביטל את הבקשה. אפשר לכתוב לו בצ׳אט.", en: "The host cancelled this request. You can write to them in the chat.", es: "El anfitrión canceló esta petición. Puedes escribirle en el chat.", hu: "Lemondva." };
const short = (e: string) => (e || "").slice(0, 60) + "…";

async function subs(role: string, col?: string, val?: string) {
  let q = sb.from("apt_push_subs").select("*").eq("role", role);
  if (col && val) q = q.eq(col, val);
  const { data, error } = await q;
  console.log("[apt] subs", role, col ?? "", val ?? "", data?.length ?? 0, error ? "DB ERROR " + JSON.stringify(error) : "");
  return data ?? [];
}
async function booking(id: string) {
  const { data } = await sb.from("sp_stays").select("id, kind, guest_name, lang, rental_slug").eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: r } = await sb.from("rentals").select("name_hu, name_he, name_en").eq("slug", data.rental_slug).maybeSingle();
  const mh = data.kind === "motorhome";
  return { ...data, house_hu: r?.name_hu || r?.name_en || (mh ? "Lakóautó" : ""), house_he: r?.name_he || r?.name_en || (mh ? "קרוואן" : ""), house_en: r?.name_en || r?.name_hu || (mh ? "Motorhome" : "") };
}
async function hostName(id: string) {
  const { data } = await sb.from("providers").select("name").eq("id", id).maybeSingle();
  return data?.name || "";
}
async function send(list: any[], build: (lang: string) => any) {
  await Promise.all(list.map(async (s) => {
    try {
      const body = JSON.stringify(build(s.lang || "en"));
      const res = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 86400, urgency: "high" });
      console.log("[apt] SENT", res?.statusCode, s.role, short(s.endpoint));
    } catch (e: any) {
      console.error("[apt] FAILED", e?.statusCode, String(e?.message ?? e), short(s.endpoint));
      if (e?.statusCode === 404 || e?.statusCode === 410) await sb.from("apt_push_subs").delete().eq("endpoint", s.endpoint);
    }
  }));
}
const text = (r: any, lang: string) => (r.lang === lang ? r.body : (r.tr?.[lang] || r.body));

Deno.serve(async (req) => {
  if (req.headers.get("x-hook-secret") !== HOOK) return new Response("forbidden", { status: 403 });
  const { table, op, record: r } = await req.json();
  console.log("[apt] event", table, op, r?.channel ?? r?.kind ?? "", r?.sender ?? "");

  if (table === "apt_messages" && op === "INSERT") {
    const b = r.booking_id ? await booking(r.booking_id) : null;
    const gUrl = "./apt.html", hUrl = "./host.html", aUrl = "./admin/apts.html";
    if (r.channel === "main") {
      if (r.sender !== "host") await send(await subs("host", "provider_id", r.provider_id), () => ({
        title: r.sender === "admin" ? `💬 Ozora Camp · ${b?.guest_name ?? ""}` : `💬 ${b?.guest_name ?? ""} · ${b?.house_hu ?? ""}`, body: text(r, "hu"), tag: "am" + r.id, url: hUrl }));
      if (r.sender !== "guest") await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({
        title: r.sender === "admin" ? "Ozora Camp" : `💬 ${lang === "he" ? (b?.house_he ?? "") : (b?.house_en ?? "")}`, body: text(r, lang), tag: "am" + r.id, url: gUrl }));
    } else if (r.channel === "guest_admin") {
      if (r.sender === "guest") await send(await subs("admin"), () => ({ title: `✉️ אורח · ${b?.guest_name ?? ""}`, body: text(r, "he"), tag: "aga" + r.id, url: aUrl }));
      else await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: "Ozora Camp", body: text(r, lang), tag: "aga" + r.id, url: gUrl }));
    } else if (r.channel === "host_admin") {
      if (r.sender === "host") { const hn = await hostName(r.provider_id); await send(await subs("admin"), () => ({ title: `✉️ בעל בית · ${hn}`, body: text(r, "he"), tag: "aha" + r.id, url: aUrl })); }
      else await send(await subs("host", "provider_id", r.provider_id), () => ({ title: "Ozora Camp · Aviel", body: text(r, "hu"), urgent: true, tag: "aha" + r.id, url: hUrl }));
    }
  } else if (table === "apt_issues" && op === "INSERT") {
    const b = await booking(r.booking_id);
    const em = r.key === "emergency";
    const note = (lang: string) => (r.note ? " · " + (r.lang === lang ? r.note : (r.note_tr?.[lang] || r.note)) : "");
    await send(await subs("host", "provider_id", r.provider_id), () => ({
      title: `${em ? "🚨" : r.urgent ? "⚠️" : "🔧"} ${ISSUE[r.key].hu} · ${b?.house_hu ?? ""}`, body: `${b?.guest_name ?? ""}${note("hu")}`, urgent: em || r.urgent, tag: "ai" + r.id, url: "./host.html" }));
    if (em) await send(await subs("admin"), () => ({ title: `🚨 חירום בדירה · ${b?.house_he ?? ""}`, body: `${b?.guest_name ?? ""}${note("he")}`, urgent: true, tag: "aem" + r.id, url: "./admin/apts.html" }));
  } else if (table === "apt_requests" && op === "INSERT") {
    const b = await booking(r.booking_id);
    if (r.kind === "checkout") {
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: b?.kind === "motorhome" ? `🚐 Visszahozta · ${b?.house_hu ?? ""}` : `🧳 Elutazott · ${b?.house_hu ?? ""}`, body: b?.kind === "motorhome" ? `${b?.guest_name ?? ""} visszahozta a lakóautót.` : `${b?.guest_name ?? ""} elhagyta a házat.`, tag: "aco" + r.id, url: "./host.html" }));
    } else {
      const note = r.note ? " · " + (r.lang === "hu" ? r.note : (r.note_tr?.hu || r.note)) : "";
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: `🛎 Kérés · ${b?.house_hu ?? ""}${r.scheduled_for ? " · " + whenHu(r.scheduled_for) : ""}`, body: `${b?.guest_name ?? ""}: ${itemsOf(r.items, "hu")}${note}`, tag: "arq" + r.id, url: "./host.html" }));
    }
  } else if (table === "apt_requests" && op === "UPDATE") {
    if (RST[r.status]) await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: "Ozora Camp", body: L(YOURS, lang).replace("{s}", L(RST[r.status], lang)), tag: "ars" + r.id + r.status, url: "./apt.html" }));
  } else if (table === "apt_issues" && op === "UPDATE" && r.status === "resolved") {
    await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: L(ISSUE[r.key], lang), body: L(FIXED, lang), tag: "ar" + r.id, url: "./apt.html" }));
  } else if (table === "apt_blocked" && op === "INSERT") {
    const b = r.booking_id ? await booking(r.booking_id) : null;
    const who = r.sender === "host" ? `בעל הבית (${await hostName(r.provider_id)})` : `האורח ${b?.guest_name ?? ""}`;
    await send(await subs("admin"), () => ({ title: `🚫 ניסיון לשתף פרטי קשר · ${b?.house_he ?? ""}`, body: `${who}: ${r.body}`, tag: "ab" + r.id, url: "./admin/apts.html" }));
  } else if (table === "apt_extras") {
    const b = await booking(r.booking_id);
    const kHu = r.kind === "food" ? "🍽 Ételrendelés" : "🚕 Fuvar";
    const ft = (n: number) => `${(n || 0).toLocaleString("hu-HU")} Ft`;
    if (op === "INSERT") {
      const note = r.lang === "hu" ? r.note : (r.note_tr?.hu || r.note);
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: `${kHu} · ${b?.house_hu ?? ""}${r.wanted_at ? " · " + whenHu(r.wanted_at) : ""}`, body: `${b?.guest_name ?? ""}: ${note} – írd be az árat`, urgent: true, tag: "aex" + r.id, url: "./host.html" }));
    } else if (r.status === "quoted") {
      await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: `${L(EXK[r.kind], lang)}: ${ft(r.price_huf)}`, body: (r.host_note ? (r.host_note_tr?.[lang] || r.host_note) + " · " : "") + L(EXQ, lang), urgent: true, tag: "aeq" + r.id, url: "./apt.html" }));
    } else if (r.status === "accepted") {
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: `✅ ${b?.guest_name ?? ""} elfogadta: ${ft(r.price_huf)}`, body: `${kHu} · ${b?.house_hu ?? ""}`, urgent: true, tag: "aea" + r.id, url: "./host.html" }));
    } else if (r.status === "declined") {
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: `✕ ${b?.guest_name ?? ""} nem kérte`, body: `${kHu} · ${ft(r.price_huf)}`, tag: "aed" + r.id, url: "./host.html" }));
    } else if (r.status === "done") {
      await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: `${L(EXK[r.kind], lang)} ✓`, body: L(EXD, lang).replace("{p}", ft(r.price_huf)), tag: "aeo" + r.id, url: "./apt.html" }));
    } else if (r.status === "cancelled" && r.cancelled_by === "host") {
      await send(await subs("guest", "booking_id", r.booking_id), (lang) => ({ title: `${L(EXK[r.kind], lang)}`, body: L(EXC, lang), tag: "aec" + r.id, url: "./apt.html" }));
    } else if (r.status === "cancelled" && r.cancelled_by === "guest") {
      await send(await subs("host", "provider_id", r.provider_id), () => ({ title: `✕ Lemondva · ${kHu}`, body: `${b?.guest_name ?? ""} · ${b?.house_hu ?? ""}`, tag: "aec" + r.id, url: "./host.html" }));
    }
  } else if (table === "apt_events" && op === "INSERT") {
    const p = r.payload || {};
    const b = p.booking_id ? await booking(p.booking_id) : null;
    if (r.kind === "issue_late") await send(await subs("admin"), () => ({ title: `⏱ תקלה דחופה בלי מענה 30 דק׳ · ${b?.house_he ?? ""}`, body: `${ISSUE[p.key]?.he ?? ""} · ${b?.guest_name ?? ""}`, urgent: true, tag: "ail" + p.id, url: "./admin/apts.html" }));
    if (r.kind === "em_repeat") await send(await subs("host", "provider_id", p.provider_id), () => ({ title: `🚨 VÉSZHELYZET · ${b?.house_hu ?? ""} – nyomd meg: Láttam (${p.n}/10)`, body: `${b?.guest_name ?? ""}`, urgent: true, tag: "aem" + p.id, url: "./host.html" }));
    if (r.kind === "em_late") await send(await subs("admin"), () => ({ title: `🚨 בעל הבית לא אישר חירום 3 דק׳ · ${b?.house_he ?? ""}`, body: `${b?.guest_name ?? ""}`, urgent: true, tag: "aeml" + p.id, url: "./admin/apts.html" }));
    if (r.kind === "req_late") await send(await subs("admin"), () => ({ title: `⏱ בעל הבית לא ראה בקשה 15 דק׳ · ${b?.house_he ?? ""}`, body: `${b?.guest_name ?? ""}: ${itemsOf(p.items, "he")}`, tag: "arl" + p.id, url: "./admin/apts.html" }));
    if (r.kind === "pre_soon") await send(await subs("host", "provider_id", p.provider_id), () => ({ title: `⏰ 1 óra múlva · ${b?.house_hu ?? ""}`, body: `${b?.guest_name ?? ""}: ${itemsOf(p.items, "hu")} · ${whenHu(p.scheduled_for)}`, tag: "aps" + p.id, url: "./host.html" }));
    if (r.kind === "nudge") await send(await subs("host", "provider_id", p.provider_id), () => ({ title: `🔔 Emlékeztető · ${b?.house_hu ?? ""}`, body: `${b?.guest_name ?? ""}: ${itemsOf(p.items, "hu")} – kérlek, nézd meg`, urgent: true, tag: "anu" + p.id, url: "./host.html" }));
    if (r.kind === "supply") { const hn = await hostName(p.provider_id); await send(await subs("admin"), () => ({ title: `📦 ${hn}: נגמר במלאי`, body: [(p.items || []).map((k: string) => SUP_HE[k] || k).join(", "), p.note_he || p.note].filter(Boolean).join(" · "), tag: "asu" + r.id, url: "./admin/apts.html" })); }
    if (r.kind === "ready_ask") await send(await subs("host", "provider_id", p.provider_id), () => ({ title: `🧹 Holnap érkeznek vendégek · ${b?.house_hu ?? ""}`, body: p.kind === "motorhome" ? "Minden kész a lakóautóban? Pipáld ki az appban." : "Minden kész? Pipáld ki az appban.", urgent: true, tag: "ary" + p.booking_id, url: "./host.html" }));
    if (r.kind === "ready_no") { const hn = await hostName(p.provider_id); await send(await subs("admin"), () => ({ title: `${p.urgent ? "🚨" : "⚠️"} ${READY_HE[p.key] ?? p.key}: לא · ${b?.house_he ?? ""}`, body: `${hn} סימן שזה לא תקין לפני ההגעה של ${b?.guest_name ?? ""}${p.urgent ? " – מים חמים 24/7 חובה!" : ""}`, urgent: !!p.urgent, tag: "arn" + p.booking_id + p.key, url: "./admin/apts.html" })); }
    if (r.kind === "ready_late") { const hn = await hostName(p.provider_id); const miss = (p.keys || []).filter((k: string) => p.checks?.[k] !== true).map((k: string) => READY_HE[k] ?? k).join(", "); await send(await subs("admin"), () => ({ title: `⏱ ${hn} לא אישר שהכל מוכן · ${b?.house_he ?? ""}`, body: `מחר מגיעים ${b?.guest_name ?? ""}. חסר: ${miss}`, urgent: true, tag: "arl" + p.booking_id, url: "./admin/apts.html" })); }
    if (r.kind === "handover_sent") await send(await subs("guest", "booking_id", p.booking_id), (lang) => ({ title: L(HO_T, lang).replace("{s}", L(HO_STAGE[p.stage] || HO_STAGE.checkin, lang)), body: L(HO_B, lang), urgent: true, tag: "aho" + p.booking_id + p.stage, url: "./apt.html" }));
    if (r.kind === "handover_ok") await send(await subs("host", "provider_id", p.provider_id), () => ({ title: `✅ A vendég elfogadta a fotókat · ${b?.house_hu ?? ""}`, body: `${b?.guest_name ?? ""} · ${HO_STAGE[p.stage]?.hu ?? ""}`, tag: "ahk" + p.booking_id + p.stage, url: "./host.html" }));
    if (r.kind === "msg_late") await send(await subs("admin"), () => ({ title: `⏱ בעל הבית לא ענה שעתיים · ${b?.house_he ?? ""}`, body: `${b?.guest_name ?? ""}: ${text(p, "he")}`, tag: "aml" + p.id, url: "./admin/apts.html" }));
  }
  return new Response("ok");
});
