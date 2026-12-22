// Daily jobs (pg_cron calls this every morning, 08:00 Hungary). Each email goes once (table mail_log).
//  1. 7 days before arrival: reminder to the guest (apartments + paid motorhomes) – dates, address/pick-up, cash, app + notifications.
//  2. Every morning with arrivals or departures: one email to Aviel – arrivals + "house ready" status (view apt_ready_status, apps chat),
//     and departures – collect the owners' 25% commission on extras.
//  3. Day after departure: "How was it?" email to the guest → review.html (stars, text, 2028 waiting list).
//  4. New reviews: email to Aviel.
//  5. Daily backup of all tables → the ozora.camp1 Gmail inbox ({k, only:"backup"} runs just this).
// Guests whose name starts with TEST: their emails go to Aviel. Deploy with "Verify JWT" OFF (checked by the token below).
import nodemailer from "npm:nodemailer@6.9.16";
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
const AVIEL = "avielabulafia@gmail.com";
const SITE = "https://vivi-aviel.github.io/ozora-camp";
const WA = "+972 52-682-1668";
const TOKEN = "3f842105ca2e4a858bfb0527c656e36aa2650b1a";
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const d = (s: string) => (s || "").slice(8, 10) + "/" + (s || "").slice(5, 7) + "/" + (s || "").slice(0, 4);
const isTest = (n: unknown) => String(n ?? "").trim().toUpperCase().startsWith("TEST");
type GL = "he" | "en" | "es";
const gLang = (x: unknown): GL => (x === "he" || x === "es" ? x : "en");
// Budapest calendar date, shifted by n days
function day(n: number) {
  const t = new Date(Date.now() + n * 86400000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit" }).format(t);
}
let TEST = false;   // {k, test:"<ref of a TEST booking>"}: runs every step for that booking now, all mail to Aviel, nothing logged
async function once(kind: string, ref: string) {
  if (TEST) return true;
  const { error } = await db.from("mail_log").insert({ kind, ref });
  return !error;   // false = already sent (primary key)
}
const send = (to: string, subject: string, html: string, text: string) => mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: TEST ? AVIEL : to, subject: (TEST ? "[TEST] " : "") + subject, html, text });

function page(lang: GL, title: string, body: string) {
  const rtl = lang === "he";
  return `<div dir="${rtl ? "rtl" : "ltr"}" style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#111;text-align:${rtl ? "right" : "left"}">
<div style="background:#0A0A0A;color:#fff;border-radius:16px;padding:18px 20px"><div style="font-size:13px;opacity:.7">Ozora Camp</div><div style="font-size:22px;font-weight:bold;margin-top:4px">${esc(title)}</div></div>${body}</div>`;
}
const p = (x: string) => `<p style="font-size:15px;line-height:1.55;margin:12px 0">${x}</p>`;
const btn = (href: string, label: string) => `<div style="text-align:center;margin:16px 0"><a href="${href}" style="display:inline-block;background:#0A0A0A;color:#fff;text-decoration:none;padding:13px 26px;border-radius:999px;font-weight:bold;font-size:16px">${esc(label)}</a></div>`;
const table = (rows: [string, string][]) => `<table style="width:100%;border-collapse:collapse;font-size:15px;background:#F4F4F0;border-radius:12px;margin:12px 0">${rows.map(([k, v], i) => `<tr><td style="padding:9px 14px;color:#555;${i ? "border-top:1px solid #e3e1da;" : ""}">${esc(k)}</td><td style="padding:9px 14px;font-weight:bold;${i ? "border-top:1px solid #e3e1da;" : ""}">${esc(v)}</td></tr>`).join("")}</table>`;

const PLACE: Record<GL, Record<string, string>> = {
  he: { camp: "המתחם של Ozora Camp (סימונטורניה)", bud: "בודפשט", air: "שדה התעופה של בודפשט" },
  en: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Budapest Airport" },
  es: { camp: "Ozora Camp (Simontornya)", bud: "Budapest", air: "Aeropuerto de Budapest" },
};
const R7: Record<GL, Record<string, string>> = {
  he: { subj: "עוד שבוע נפגשים!", hi: "שלום", intro: "עוד שבוע ההזמנה שלך מתחילה. הנה כל מה שצריך לזכור:", unit: "מקום", in: "כניסה", out: "יציאה", from: "מ־", by: "עד", addr: "כתובת",
    pick: "איסוף", ret: "החזרה", nav: "ניווט", docs: "באיסוף: דרכון ורישיון נהיגה של כל נהג.", dep: "פיקדון במזומן לבעל הקרוואן באיסוף:",
    cash: "💶 כדאי להביא מזומן בפורינט (HUF) – לתוספות כמו ארוחות והסעות שמזמינים באפליקציה, ומשלמים לבעל הבית במזומן.",
    app: "📲 עוד לא התקנתם את האפליקציה? זה הזמן – דרכה מדברים עם בעל הבית, וכל הודעה מתורגמת אוטומטית.", open: "פתחו את האפליקציה",
    bell: "🔔 אל תשכחו להפעיל התראות (פותחים מהאייקון במסך הבית).", q: "שאלות? וואטסאפ:", bye: "נתראה! Ozora Camp" },
  en: { subj: "One week to go!", hi: "Hello", intro: "Your booking starts in one week. Here is everything to remember:", unit: "Place", in: "Check-in", out: "Check-out", from: "from ", by: "by ", addr: "Address",
    pick: "Pick-up", ret: "Return", nav: "Directions", docs: "At pick-up: passport and driving licence of every driver.", dep: "Cash deposit to the owner at pick-up:",
    cash: "💶 Bring some cash in forints (HUF) – for extras like meals and transfers that you order in the app and pay the host in cash.",
    app: "📲 Haven't installed the app yet? Now is the time – it's how you talk with the host, and every message is translated automatically.", open: "Open the app",
    bell: "🔔 Don't forget to turn on notifications (open the app from the home-screen icon).", q: "Questions? WhatsApp:", bye: "See you soon! Ozora Camp" },
  es: { subj: "¡Falta una semana!", hi: "Hola", intro: "Tu reserva empieza dentro de una semana. Esto es lo que debes recordar:", unit: "Lugar", in: "Entrada", out: "Salida", from: "desde las ", by: "hasta las ", addr: "Dirección",
    pick: "Recogida", ret: "Devolución", nav: "Cómo llegar", docs: "En la recogida: pasaporte y carné de conducir de cada conductor.", dep: "Depósito en efectivo al dueño en la recogida:",
    cash: "💶 Lleva algo de efectivo en forintos (HUF) – para extras como comidas y traslados que pides en la app y pagas al anfitrión en efectivo.",
    app: "📲 ¿Aún no instalaste la app? Es el momento – con ella hablas con el anfitrión y cada mensaje se traduce automáticamente.", open: "Abrir la app",
    bell: "🔔 No olvides activar los avisos (abre la app desde el icono de la pantalla de inicio).", q: "¿Preguntas? WhatsApp:", bye: "¡Hasta pronto! Ozora Camp" },
};
const RV: Record<GL, Record<string, string>> = {
  he: { subj: "איך היה? 💚", hi: "שלום", body: "תודה שהתארחתם איתנו! נשמח מאוד לשמוע איך היה – זה לוקח חצי דקה ועוזר לנו להשתפר.", b: "לדרג את השהות", wait: "רוצים לחזור ב-2028? סמנו בדף ונשמור לכם מקום – תשמעו ראשונים כשההזמנות נפתחות.", bye: "תודה! Ozora Camp" },
  en: { subj: "How was it? 💚", hi: "Hello", body: "Thank you for staying with us! We'd love to hear how it was – it takes half a minute and helps us improve.", b: "Rate your stay", wait: "Want to come back in 2028? Tick the box on the page and we'll save you a spot – you'll hear first when booking opens.", bye: "Thank you! Ozora Camp" },
  es: { subj: "¿Qué tal? 💚", hi: "Hola", body: "¡Gracias por alojarte con nosotros! Nos encantaría saber qué tal fue – lleva medio minuto y nos ayuda a mejorar.", b: "Valorar la estancia", wait: "¿Quieres volver en 2028? Marca la casilla en la página y te guardamos un sitio – serás el primero en saberlo cuando abran las reservas.", bye: "¡Gracias! Ozora Camp" },
};

// 5. Daily backup of all tables → the ozora.camp1 Gmail inbox (a copy outside Supabase; the free plan has no backups).
//    backup_dump() = every public table as JSON (service_role only; owner login codes left out). Sent as a .json.gz attachment.
async function backup(today: string): Promise<string> {
  try {
    const { data: dump, error } = await db.rpc("backup_dump");
    if (error || !dump) throw new Error(error?.message ?? "empty");
    const gz = new Uint8Array(await new Response(new Blob([JSON.stringify(dump)]).stream().pipeThrough(new CompressionStream("gzip"))).arrayBuffer());
    const n = Object.values((dump as any).tables ?? {}).reduce((a: number, r: any) => a + (Array.isArray(r) ? r.length : 0), 0);
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: GMAIL_USER, subject: `Backup Ozora Camp ${today}`,
      text: `Daily automatic backup – ${today}\n${n} rows, all tables. Keep these emails; to restore, send the file to the site chat.`,
      attachments: [{ filename: `ozora-camp-backup-${today}.json.gz`, content: gz, contentType: "application/gzip" }] });
    return `backup ${n} rows ${gz.length} bytes`;
  } catch (e) {
    console.error("backup failed", e);
    await mailer.sendMail({ from: `Ozora Camp <${GMAIL_USER}>`, to: AVIEL, subject: "⚠️ הגיבוי היומי נכשל", text: "הגיבוי האוטומטי של היום לא נשמר. תכתוב לצ׳אט של האתר.\n\n" + String(e).slice(0, 200) });
    return "backup FAILED";
  }
}

Deno.serve(async (req) => {
  let b: any = {};
  try { b = await req.json(); } catch { /* */ }
  if (b.k !== TOKEN) return new Response("no", { status: 403 });
  const out: string[] = [];
  let today = day(0), in7 = day(7), yday = day(-1);
  TEST = false;
  if (b.only === "backup") return new Response(JSON.stringify({ ok: true, done: [await backup(today)] }), { headers: { "Content-Type": "application/json" } });   // manual check
  if (b.test) {
    const { data: t } = await db.from("sp_stays").select("check_in,check_out,guest_name").eq("ref", String(b.test)).maybeSingle();
    if (!t || !isTest(t.guest_name)) return new Response("test needs a TEST booking", { status: 400 });
    TEST = true; in7 = t.check_in; today = t.check_out; yday = t.check_out;
  }

  let qa = db.from("sp_stays").select("*").eq("status", "confirmed").in("check_in", [in7]);
  let qb = db.from("sp_stays").select("*").eq("status", "confirmed").in("check_out", [today, yday]);
  if (TEST) { qa = qa.eq("ref", String(b.test)); qb = qb.eq("ref", String(b.test)); }
  const { data: stays } = await qa.limit(200);
  const { data: leaving } = await qb.limit(200);
  const { data: units } = await db.from("rentals").select("slug,name_he,name_en,provider_id,price");
  const { data: provs } = await db.from("providers").select("id,name");
  const U = new Map((units ?? []).map((u: any) => [u.slug, u]));
  const P = new Map((provs ?? []).map((x: any) => [x.id, x.name]));

  // details we need per stay (email, paid, address, times)
  async function detail(s: any) {
    if (s.kind === "apartment") {
      const { data: a } = await db.from("apt_bookings").select("email,app_token").eq("id", s.id).maybeSingle();
      const { data: c } = await db.from("rental_costs").select("owner_price,address").eq("slug", s.rental_slug).maybeSingle();
      return { email: a?.email ?? "", paid: true, addr: String(c?.address ?? ""), cin: String(c?.owner_price?.checkin || "15:00"), cout: String(c?.owner_price?.checkout || "11:00") };
    }
    const { data: r } = await db.from("rv_requests").select("data").eq("id", s.id).maybeSingle();
    const { data: c } = await db.from("rv_contracts").select("paid_at,email").eq("ref", s.ref).maybeSingle();
    return { email: c?.email || r?.data?.email || "", paid: !!c?.paid_at, addr: "", cin: String(r?.data?.pt ?? ""), cout: String(r?.data?.rt ?? ""), fl: String(r?.data?.fl ?? "") };
  }
  const unitName = (s: any, l: GL) => { const u: any = U.get(s.rental_slug) ?? {}; return (l === "he" ? u.name_he : u.name_en) || u.name_en || s.rental_slug; };
  const app = (s: any) => `${SITE}/apt.html?b=${s.id}&k=${s.app_token}`;

  // 1. one week before arrival
  for (const s of stays ?? []) {
    const x = await detail(s);
    if (!x.paid || !x.email) continue;
    if (!(await once("remind7", s.ref))) continue;
    const l = gLang(s.lang), t = R7[l], ex = s.extra ?? {};
    const rows: [string, string][] = s.kind === "apartment"
      ? [[t.unit, unitName(s, l)], [t.addr, x.addr], [t.in, `${d(s.check_in)} (${t.from}${x.cin})`], [t.out, `${d(s.check_out)} (${t.by}${x.cout})`]]
      : [[t.unit, unitName(s, l)], [t.pick, `${d(s.check_in)}${x.cin ? " " + x.cin : ""} · ${PLACE[l][ex.pickup] ?? ""}`], [t.ret, `${d(s.check_out)}${x.cout ? " " + x.cout : ""} · ${PLACE[l][ex.return] ?? ""}`], ...((x as any).fl ? [["✈️", String((x as any).fl)] as [string, string]] : [])];
    const dep = Number((U.get(s.rental_slug) as any)?.price?.deposit) || 0;
    const nav = x.addr ? `${p(`<a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.addr)}" style="color:#1A73E8;font-weight:bold">📍 Google Maps</a> &nbsp; <a href="https://waze.com/ul?q=${encodeURIComponent(x.addr)}&navigate=yes" style="color:#05A8E6;font-weight:bold">🚗 Waze</a>`)}` : "";
    const rv = s.kind === "motorhome" ? p(esc(t.docs)) + (dep ? p(`${esc(t.dep)} <b>€${dep}</b>`) : "") : "";
    const html = page(l, t.subj, `${p(esc(`${t.hi} ${s.guest_name},`))}${p(esc(t.intro))}${table(rows)}${nav}${rv}${p(esc(t.cash))}${p(esc(t.app))}${btn(app(s), t.open)}${p(esc(t.bell))}${p(`${esc(t.q)} <span dir="ltr">${WA}</span>`)}${p(esc(t.bye))}`);
    const text = [`${t.hi} ${s.guest_name},`, "", t.intro, ...rows.map(([k, v]) => `${k}: ${v}`), "", ...(s.kind === "motorhome" ? [t.docs, ...(dep ? [`${t.dep} €${dep}`] : [])] : []), t.cash, "", t.app, `${t.open}: ${app(s)}`, t.bell, "", `${t.q} ${WA}`, t.bye].join("\n");
    const to = isTest(s.guest_name) ? AVIEL : x.email;
    await send(to, `${t.subj} – ${unitName(s, l)} (#${s.ref})`, html, text);
    if (to !== AVIEL) await send(AVIEL, `[copy] ${t.subj} – ${s.guest_name} (#${s.ref})`, `<p style="font-family:Arial">Sent to ${esc(to)}</p>${html}`, `Sent to ${to}\n\n${text}`);
    out.push(`remind7 ${s.ref}`);
  }

  // 2. morning email to Aviel: today's arrivals (+ "house ready" check from the apps chat, view apt_ready_status) and departures (commission)
  let qc = db.from("sp_stays").select("*").eq("status", "confirmed");
  qc = TEST ? qc.eq("ref", String(b.test)) : qc.eq("check_in", today);
  const { data: arr } = await qc.limit(200);
  const deps = (leaving ?? []).filter((s: any) => s.check_out === today);
  if ((arr?.length || deps.length) && (await once("today", today))) {
    const ids = (arr ?? []).map((s: any) => s.id);
    const { data: rs } = ids.length ? await db.from("apt_ready_status").select("*").in("booking_id", ids) : { data: [] as any[] };
    const R = new Map((rs ?? []).map((r: any) => [r.booking_id, r]));
    const LBL: Record<string, string> = { cleaning: "ניקיון", hot_water: "מים חמים 24/7", ac: "מזגן", linen: "מצעים ומגבות", key: "מפתח/כניסה", tank: "מיכל דלק מלא", gas: "גז", papers: "מסמכים ברכב" };
    const ready = (s: any) => {
      const r: any = R.get(s.id);
      if (!r) return "⚠️ לא נעשתה בדיקת \"הבית מוכן\"";
      const no = (r.keys ?? []).filter((k: string) => r.checks?.[k] === false).map((k: string) => LBL[k] ?? k);
      if (r.hot_water_no) { const other = no.filter((x: string) => x !== LBL.hot_water); return `🚨 אין מים חמים!${other.length ? " גם: " + other.join(", ") : ""}`; }
      if (r.has_no) return `❌ לא תקין: ${no.join(", ")}`;
      if (r.done_at) return "✅ הבית מוכן";
      const miss = (r.keys ?? []).filter((k: string) => r.checks?.[k] !== true).map((k: string) => LBL[k] ?? k);
      return `⏳ הבעלים לא אישר${miss.length ? ": " + miss.join(", ") : ""}`;
    };
    const owner = (s: any) => P.get((U.get(s.rental_slug) as any)?.provider_id) ?? "-";
    const icon = (s: any) => s.kind === "motorhome" ? "🚐" : "🏠";
    const aRows: [string, string][] = (arr ?? []).map((s: any) => [`#${s.ref}`, `${icon(s)} ${unitName(s, "he")} · ${s.guest_name} · בעלים: ${owner(s)} · ${ready(s)}`]);
    // commission on extras per departure (view apt_extras_due, apps chat Need D)
    const dIds = deps.map((s: any) => s.id);
    const { data: dues } = dIds.length ? await db.from("apt_extras_due").select("booking_id,total_huf,commission_huf,n_extras").in("booking_id", dIds) : { data: [] as any[] };
    const DUE = new Map((dues ?? []).map((x: any) => [x.booking_id, x]));
    const ft = (n: number) => Number(n || 0).toLocaleString("en-US").replace(/,/g, " ") + " Ft";
    const due = (s: any) => { const x: any = DUE.get(s.id); return x && x.commission_huf > 0 ? `💰 עמלה לגבות: ${ft(x.commission_huf)} (${x.n_extras} תוספות, סה״כ ${ft(x.total_huf)})` : "אין תוספות – אין עמלה"; };
    const dueSum = deps.reduce((a: number, s: any) => a + (Number((DUE.get(s.id) as any)?.commission_huf) || 0), 0);
    const dRows: [string, string][] = deps.map((s: any) => [`#${s.ref}`, `${icon(s)} ${unitName(s, "he")} · ${s.guest_name} · בעלים: ${owner(s)} · ${due(s)}`]);
    const h3 = (x: string) => `<h3 style="font-size:17px;margin:20px 0 4px">${esc(x)}</h3>`;
    const body = (aRows.length ? h3(`הגעות היום (${aRows.length})`) + table(aRows) : "")
      + (dRows.length ? h3(`עזיבות היום (${dRows.length})`) + table(dRows) + p(`${dueSum ? `<b>סה״כ עמלה לגבות היום: ${ft(dueSum)}</b><br>` : ""}היום בעלי הבית צריכים להעביר לך את העמלה (25%) על התוספות שהוזמנו באפליקציה – ארוחות והסעות. בקרוואן: לוודא שהרכב הוחזר ושהפיקדון הוחזר ללקוח.`) : "")
      + btn(`${SITE}/admin/apts.html`, "פתח את הצ׳אטים");
    const bad = aRows.some(([, v]) => /🚨|❌|⚠️|⏳/.test(v));
    await send(AVIEL, `${bad ? "⚠️ " : ""}היום – ${aRows.length} הגעות, ${dRows.length} עזיבות${dueSum ? ` · עמלה ${ft(dueSum)}` : ""} (${d(today)})`, page("he", `היום – ${d(today)}`, body),
      [...(aRows.length ? ["הגעות היום:", ...aRows.map(([k, v]) => `${k} ${v}`)] : []), ...(dRows.length ? ["", "עזיבות היום (לגבות עמלה 25% על תוספות):", ...dRows.map(([k, v]) => `${k} ${v}`)] : [])].join("\n"));
    out.push(`today a${aRows.length} d${dRows.length}`);
  }

  // 3. day after departure → review request
  for (const s of (leaving ?? []).filter((s: any) => s.check_out === yday)) {
    const x = await detail(s);
    if (!x.paid || !x.email) continue;
    if (!(await once("review", s.ref))) continue;
    const l = gLang(s.lang), t = RV[l];
    const link = `${SITE}/review.html?b=${s.id}&k=${s.app_token}&l=${l}`;
    const html = page(l, t.subj, `${p(esc(`${t.hi} ${String(s.guest_name).split(" ")[0]},`))}${p(esc(t.body))}${btn(link, t.b)}${p(esc(t.wait))}${p(esc(t.bye))}`);
    const text = [`${t.hi} ${s.guest_name},`, "", t.body, `${t.b}: ${link}`, "", t.wait, "", t.bye].join("\n");
    await send(isTest(s.guest_name) ? AVIEL : x.email, t.subj, html, text);
    out.push(`review ${s.ref}`);
  }

  // 4. new reviews → Aviel
  const { data: revs } = TEST ? { data: [] as any[] } : await db.from("reviews").select("*").order("created_at").limit(50);
  for (const r of revs ?? []) {
    if (!(await once("review_seen", r.id))) continue;
    const stars = "★".repeat(r.stars) + "☆".repeat(5 - r.stars);
    const html = page("he", `ביקורת חדשה ${stars}`, `${table([["אורח", r.guest_name], ["הזמנה", "#" + r.ref], ["דירוג", stars], ["רשימת 2028", r.waitlist_2028 ? "✅ כן – רוצה מקום" : "לא"]])}${r.text ? p(esc(r.text)) : ""}`);
    await send(AVIEL, `ביקורת חדשה ${stars} – ${r.guest_name}${r.waitlist_2028 ? " · רוצה 2028" : ""}`, html, `${r.guest_name} #${r.ref} ${stars}\n${r.text ?? ""}\n2028: ${r.waitlist_2028 ? "yes" : "no"}`);
    out.push(`review_seen ${r.ref}`);
  }
  // 5. daily backup (see backup() above)
  if (!TEST && (await once("backup", today))) out.push(await backup(today));
  return new Response(JSON.stringify({ ok: true, today, done: out }), { headers: { "Content-Type": "application/json" } });
});
