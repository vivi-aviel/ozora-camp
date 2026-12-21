// Ozora Camp suppliers app: handover photos (Need B). Private bucket "handover", read/written only here with the service role.
// Owners upload/delete with their p/k token; guests and owners list with their own credentials; Aviel lists with his admin login.
// Photos are removed 30 days after check-out. Deploy with "Verify JWT" OFF (the function checks credentials itself).
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const sb = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const BUCKET = "handover";
const MAX = 12;
const STAGES = ["pickup", "return", "checkin"];
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function stay(id: string) {
  const { data } = await sb.from("sp_stays").select("id, provider_id, app_token, check_out, status").eq("id", id).maybeSingle();
  return data;
}
async function hostOk(p: string, k: string) {
  if (!p || !k || k.length < 20) return false;
  const { data } = await sb.from("apt_host_access").select("provider_id").eq("provider_id", p).eq("token", k).eq("revoked", false).maybeSingle();
  return !!data;
}
async function adminOk(req: Request) {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const c = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data } = await c.rpc("is_admin");
  return data === true;
}
async function signed(rows: any[]) {
  const paths = rows.flatMap((r) => (r.photos || []).map((x: any) => x.path));
  const map: Record<string, string> = {};
  if (paths.length) {
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(paths, 3600);
    for (const d of data || []) if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  }
  return rows.map((r) => ({ ...r, photos: (r.photos || []).map((x: any) => ({ ...x, url: map[x.path] || null })) }));
}
async function cleanup() {
  const cut = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const { data: rows } = await sb.from("apt_handover").select("id, booking_id, photos").limit(200);
  for (const r of rows || []) {
    const s = await stay(r.booking_id);
    if (s && s.check_out >= cut) continue;
    const paths = (r.photos || []).map((x: any) => x.path);
    if (paths.length) await sb.storage.from(BUCKET).remove(paths);
    await sb.from("apt_handover").delete().eq("id", r.id);
    console.log("[files] cleaned", r.id, paths.length);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let a: any;
  try { a = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const booking = String(a.booking || "");
  const s = booking ? await stay(booking) : null;
  if (!s) return json({ error: "not found" }, 404);

  if (a.action === "upload" || a.action === "delete") {
    if (!(await hostOk(a.p, a.k)) || s.provider_id !== a.p) return json({ error: "not found" }, 404);
    const stage = String(a.stage || "");
    if (!STAGES.includes(stage)) return json({ error: "bad stage" }, 400);
    let { data: h } = await sb.from("apt_handover").select("*").eq("booking_id", booking).eq("stage", stage).maybeSingle();
    if (a.action === "upload") {
      if (h && (h.photos || []).length >= MAX) return json({ error: "too many" }, 400);
      const b64 = String(a.data || "").replace(/^data:image\/\w+;base64,/, "");
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      if (bytes.length < 1000 || bytes.length > 3_000_000) return json({ error: "size" }, 400);
      const path = `${booking}/${stage}/${crypto.randomUUID()}.jpg`;
      const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg" });
      if (up.error) { console.error("[files] upload", up.error); return json({ error: "upload" }, 500); }
      const photo = { path, at: new Date().toISOString() };
      if (!h) {
        const ins = await sb.from("apt_handover").insert({ booking_id: booking, provider_id: s.provider_id, stage, photos: [photo] }).select().single();
        h = ins.data;
      } else {
        const upd = await sb.from("apt_handover").update({ photos: [...(h.photos || []), photo], updated_at: new Date().toISOString(), guest_ok_at: null }).eq("id", h.id).select().single();
        h = upd.data;
      }
    } else {
      if (!h) return json({ error: "not found" }, 404);
      const path = String(a.path || "");
      if (!(h.photos || []).some((x: any) => x.path === path)) return json({ error: "not found" }, 404);
      await sb.storage.from(BUCKET).remove([path]);
      const upd = await sb.from("apt_handover").update({ photos: h.photos.filter((x: any) => x.path !== path), updated_at: new Date().toISOString(), guest_ok_at: null }).eq("id", h.id).select().single();
      h = upd.data;
    }
    return json({ handover: (await signed([h]))[0] });
  }

  if (a.action === "list") {
    let ok = false, guest = false;
    if (a.role === "guest") { ok = !!a.k && a.k === s.app_token; guest = true; }
    else if (a.role === "host") ok = (await hostOk(a.p, a.k)) && s.provider_id === a.p;
    else if (a.role === "admin") ok = await adminOk(req);
    if (!ok) return json({ error: "not found" }, 404);
    let q = sb.from("apt_handover").select("*").eq("booking_id", booking).order("created_at");
    if (guest) q = q.not("sent_at", "is", null);
    const { data } = await q;
    if (Math.random() < 0.05) cleanup().catch((e) => console.error("[files] cleanup", e));
    return json({ handovers: await signed(data || []) });
  }
  return json({ error: "bad action" }, 400);
});
