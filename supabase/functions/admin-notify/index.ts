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
const d = (s: string) => (s || "").slice(8, 10) + "/" + (s || "").slice(5, 7);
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
      p = { title: `📩 בקשה חדשה · ${TYPE_HE[r.req_type] ?? r.req_type}`, body: `${r.names} · ${r.guests} אורחים · ${d(r.check_in)} → ${d(r.check_out)}`, tag: "bk" + r.id, url: "./admin/#requests" };
    }
  } else if (table === "rv_requests") {
    const { data: r } = await db.from("rv_requests").select("id,ref,data,status,created_at,decided_at,owner_note").eq("id", id).maybeSingle();
    if (r) {
      const x = r.data ?? {};
      if (op === "INSERT" && recent(r.created_at)) {
        p = { title: `🚐 בקשת קרוואן חדשה · #${r.ref}`, body: `${x.name} · ${d(x.pd)} → ${d(x.rd)} · ${x.ppl} אנשים · ממתין לבעלים`, tag: "rq" + r.id, url: "./admin/#rv" };
      } else if (op === "UPDATE" && r.status !== "new" && recent(r.decided_at)) {
        const ok = r.status === "approved";
        p = { title: ok ? `✅ הבעלים אישר · #${r.ref}` : `❌ לא פנוי · #${r.ref}`, body: `${x.name} · ${d(x.pd)} → ${d(x.rd)}${ok ? " · נשלח חוזה ללקוח" : ""}`, tag: "rd" + r.id, url: "./admin/#rv" };
      }
    }
  } else if (table === "rv_contracts") {
    const { data: r } = await db.from("rv_contracts").select("id,ref,signer_name,booking,signed_at").eq("id", id).maybeSingle();
    if (r && recent(r.signed_at)) {
      const b = r.booking?.booking ?? {};
      p = { title: `✍️ חוזה נחתם · #${r.ref}`, body: `${r.signer_name} · ${d(b.pd)} → ${d(b.rd)} · לשלוח פרטי תשלום`, tag: "ct" + r.id, url: "./admin/#rv" };
    }
  }
  if (!p) return new Response("skip");
  const n = await pushAdmins(p);
  return new Response(`sent to ${n}`);
});
