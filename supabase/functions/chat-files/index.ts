// Ozora Camp: photos and documents in every chat (apartments/motorhomes app and rooms app).
// Private bucket "chat". Credentials are checked in SQL (_chat_prefix / _chat_post / _chat_can, service role only):
//   apt_guest {b,k} · apt_host {p,k} · room_guest {token} · apt_admin / room_staff = the logged-in user (checked with is_admin / is_staff).
// The message is inserted here, so the usual push notifications fire from the database triggers.
// Files are removed 30 days after the stay ends. Deploy with "Verify JWT" OFF.
import { createClient } from "npm:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const sb = createClient(URL_, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
const BUCKET = "chat";
const ROLES = ["apt_guest", "apt_host", "apt_admin", "room_guest", "room_staff"];
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };
const MAX = 6_000_000;
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, "Content-Type": "application/json" } });

async function userIs(req: Request, fn: "is_admin" | "is_staff") {
  const auth = req.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return false;
  const c = createClient(URL_, ANON, { global: { headers: { Authorization: auth } } });
  const { data } = await c.rpc(fn);
  return data === true;
}
async function cleanup() {
  const { data } = await sb.rpc("_chat_expired", { p_limit: 100 });
  for (const r of data || []) {
    if (r.path) await sb.storage.from(BUCKET).remove([r.path]);
    await sb.rpc("_chat_expire", { p_tbl: r.tbl, p_id: r.id });
  }
  if (data?.length) console.log("[chat] expired", data.length);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let a: any;
  try { a = await req.json(); } catch { return json({ error: "bad" }, 400); }
  const role = String(a.role || "");
  if (!ROLES.includes(role)) return json({ error: "bad role" }, 400);
  const c = a.creds || {};
  let admin = false;
  if (role === "apt_admin" && !(await userIs(req, "is_admin"))) return json({ error: "not found" }, 404);
  if (role === "room_staff") { if (!(await userIs(req, "is_staff"))) return json({ error: "not found" }, 404); admin = await userIs(req, "is_admin"); }

  if (a.action === "send") {
    const t = a.target || {};
    const mime = String(a.mime || "");
    if (!MIME[mime]) return json({ error: "type" }, 400);
    const b64 = String(a.data || "").replace(/^data:[^;]+;base64,/, "");
    let bytes: Uint8Array;
    try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)); } catch { return json({ error: "bad file" }, 400); }
    if (bytes.length < 200 || bytes.length > MAX) return json({ error: "size" }, 400);
    const { data: prefix, error: pe } = await sb.rpc("_chat_prefix", { p_role: role, p_c: c, p_t: t });
    if (pe || !prefix) { if (pe) console.error("[chat] prefix", pe); return json({ error: "not found" }, 404); }
    const path = `${prefix}/${crypto.randomUUID()}.${MIME[mime]}`;
    const up = await sb.storage.from(BUCKET).upload(path, bytes, { contentType: mime });
    if (up.error) { console.error("[chat] upload", up.error); return json({ error: "upload" }, 500); }
    const name = String(a.name || (mime === "application/pdf" ? "document.pdf" : "photo.jpg")).slice(0, 120);
    const att = { path, name, mime, size: bytes.length };
    const caption = String(a.caption || "").trim().slice(0, 1500);
    const body = caption || (mime.startsWith("image/") ? "📷" : "📎 " + name);
    const { data: res, error } = await sb.rpc("_chat_post", { p_role: role, p_c: c, p_t: t, p_att: att, p_body: body, p_lang: a.lang || null, p_tr: caption ? (a.tr || {}) : {}, p_admin: admin });
    if (error || res !== "ok") {
      await sb.storage.from(BUCKET).remove([path]);
      if (error) { console.error("[chat] post", error); return json({ error: "not found" }, 404); }
      return json({ result: res });
    }
    if (Math.random() < 0.05) cleanup().catch((e) => console.error("[chat] cleanup", e));
    return json({ result: "ok", att });
  }

  if (a.action === "sign") {
    const paths: string[] = (Array.isArray(a.paths) ? a.paths : []).map(String).slice(0, 60);
    const ok: string[] = [];
    for (const p of paths) {
      const { data } = await sb.rpc("_chat_can", { p_role: role, p_c: c, p_path: p });
      if (data === true) ok.push(p);
    }
    const urls: Record<string, string> = {};
    if (ok.length) {
      const { data } = await sb.storage.from(BUCKET).createSignedUrls(ok, 3600);
      for (const d of data || []) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
    }
    return json({ urls });
  }
  return json({ error: "bad action" }, 400);
});
