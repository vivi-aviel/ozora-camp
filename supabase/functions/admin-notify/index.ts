// Push notifications to Aviel (admin devices) for website activity:
// new room/caravan request, new motorhome request, owner approved/declined, signed contract.
// Called by database triggers with {table, id}; the row is re-read here, so only real recent events notify.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (shared with rooms-push). Deploy with "Verify JWT" OFF.
import webpush from "npm:web-push@3.6.7";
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
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "mailto:ozoracamp.app@gmail.com", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

const TYPE_HE: Record<string, string> = { room2: "חדר ל-2", room3: "חדר ל-3", caravan: "קרוואן במתחם" };
const d = (s: string) => (s || "").slice(8, 10) + "." + (s || "").slice(5, 7);
// dates as one left-to-right block so they don't get mixed up inside Hebrew text
const range = (a: string, b: string) => {
  const n = a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : 0;
  return `\u2066${d(a)}–${d(b)}\u2069${n ? ` (${n} לילות)` : ""}`;
};
const name = (x: unknown) => `\u2068${String(x ?? "").trim()}\u2069`;
const recent = (iso: string | null, min = 10) => !!iso && Date.now() - Date.parse(iso) < min * 60000;

async function pushAdmins(payload: Record<string, unknown>) {
  const { data: subs } = await db.from("push_subscriptions").select("*").eq("role", "admin");
  const body = JSON.stringify(payload);
  await Promise.all((subs ?? []).map(async (s: any) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, { TTL: 86400, urgency: "high" });
    } catch (e: any) {
      console.error("push failed", e?.statusCode);
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("push_subscriptions").delete().eq("endpoint", s.endpoint);
    }
  }));
  return (subs ?? []).length;
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method not allowed", { status: 405 });
  let table = "", id = "", op = "";
  try { const b = await req.json(); table = String(b.table ?? ""); id = String(b.id ?? ""); op = String(b.op ?? ""); } catch { /* bad */ }
  if (!id) return new Response("bad request", { status: 400 });
  let p: Record<string, unknown> | null = null;

  if (table === "bookings") {
    const { data: r } = await db.from("bookings").select("id,source,status,req_type,guests,names,check_in,check_out,created_at").eq("id", id).maybeSingle();
    if (r && r.source === "website" && r.status === "request" && recent(r.created_at)) {
      p = { title: `בקשה חדשה – ${TYPE_HE[r.req_type] ?? r.req_type}`, body: `${name(r.names)}, ${r.guests} אורחים\n${range(r.check_in, r.check_out)}`, tag: "bk" + r.id, url: "./admin/#requests" };
    }
  } else if (table === "rv_requests") {
    const { data: r } = await db.from("rv_requests").select("id,ref,data,status,created_at,decided_at,owner_note").eq("id", id).maybeSingle();
    if (r) {
      const x = r.data ?? {};
      if (op === "INSERT" && recent(r.created_at)) {
        p = { title: `בקשה חדשה – קרוואן ממונע`, body: `${name(x.name)}, ${x.ppl} אנשים\n${range(x.pd, x.rd)} · ממתין לאישור הבעלים`, tag: "rq" + r.id, url: "./admin/#rv" };
      } else if (op === "UPDATE" && (r.status === "owner_ok" || r.status === "owner_no") && recent(r.decided_at)) {
        const ok = r.status === "owner_ok";
        p = { title: ok ? `הבעלים אישר – לשלוח חוזה?` : `הבעלים: לא פנוי`, body: `${name(x.name)}\n${range(x.pd, x.rd)} · מחכה לאישור שלך`, tag: "rd" + r.id, url: "./admin/#requests" };
      }
    }
  } else if (table === "apt_bookings") {
    const { data: r } = await db.from("apt_bookings").select("id,ref,guest_name,guests,check_in,check_out,status,created_at,rental_slug").eq("id", id).maybeSingle();
    if (r && op === "INSERT" && r.status === "pending" && recent(r.created_at)) {
      const { data: u } = await db.from("rentals").select("name_he").eq("slug", r.rental_slug).maybeSingle();
      p = { title: `בקשה חדשה – דירה`, body: `${name(r.guest_name)}, ${r.guests} אורחים · ${u?.name_he ?? r.rental_slug}\n${range(r.check_in, r.check_out)}`, tag: "ap" + r.id, url: "./admin/#requests" };
    }
  } else if (table === "rv_contracts") {
    const { data: r } = await db.from("rv_contracts").select("id,ref,signer_name,booking,signed_at").eq("id", id).maybeSingle();
    if (r && recent(r.signed_at)) {
      const b = r.booking?.booking ?? {};
      p = { title: `חוזה נחתם – קרוואן ממונע`, body: `${name(r.signer_name)}\n${range(b.pd, b.rd)} · לשלוח פרטי תשלום`, tag: "ct" + r.id, url: "./admin/#rv" };
    }
  }
  if (!p) return new Response("skip");
  const n = await pushAdmins(p);
  return new Response(`sent to ${n}`);
});
