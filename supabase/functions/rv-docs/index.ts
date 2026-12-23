// Motorhome renter documents: driving licence (front + back) and passport photo page, for the main driver and the second driver.
// Called from rv-contract.html (before signing) and rv-docs.html (upload later). Files go to the private bucket "rv-docs" as
// <ref>/<slot>.<ext>. Only Aviel (admin) can read them (storage policy). daily-jobs deletes them 30 days after the return date.
//   POST multipart: ref, slot, file              → { ok, slots }
//   POST json:      { ref, action: "status" }    → { ok, slots, d2 }   (which slots are already uploaded; d2 = second driver named)
//   POST json:      { action: "cleanup" }        → deletes every folder whose return date was 30+ days ago (pg_cron 'rv-docs-cleanup', daily).
//                   Safe to call by anyone: it only removes what is already due.
// The booking ref (8 random letters/digits, only in the customer's own links) is the key. Uploads are allowed only for an
// approved request whose return date has not passed. Deploy with "Verify JWT" OFF.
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
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type, apikey, authorization, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const SLOTS = ["d1_lic_f", "d1_lic_b", "d1_pass", "d2_lic_f", "d2_lic_b", "d2_pass"];
const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "application/pdf": "pdf" };
const MAX = 10 * 1024 * 1024;

function budapestToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}
async function booking(ref: string) {
  if (!/^[A-Za-z0-9]{4,16}$/.test(ref)) return null;
  const { data: rq } = await db.from("rv_requests").select("ref,status,data").eq("ref", ref).maybeSingle();
  if (!rq || rq.status !== "approved") return null;
  const rd = String(rq.data?.rd ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rd) || rd < budapestToday()) return null;   // too late after the return date
  const { data: c } = await db.from("rv_contracts").select("driver2").eq("ref", ref).order("signed_at", { ascending: false }).limit(1).maybeSingle();
  return { rq, d2: !!String(c?.driver2 ?? "").trim() };
}
async function present(ref: string) {
  const { data } = await db.storage.from("rv-docs").list(ref, { limit: 100 });
  return [...new Set((data ?? []).map((f) => f.name.replace(/\.[a-z]+$/, "")).filter((s) => SLOTS.includes(s)))];
}

// Delete documents 30 days after the return date (or 30 days after upload when the booking is gone).
async function cleanup() {
  const cut = new Date(Date.now() - 30 * 86400000);
  const cutDay = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Budapest", year: "numeric", month: "2-digit", day: "2-digit" }).format(cut);
  const { data: dirs } = await db.storage.from("rv-docs").list("", { limit: 1000 });
  const done: string[] = [];
  for (const d of dirs ?? []) {
    const ref = d.name;
    const { data: files } = await db.storage.from("rv-docs").list(ref, { limit: 100 });
    if (!files?.length) continue;
    const { data: rq } = await db.from("rv_requests").select("data").eq("ref", ref).maybeSingle();
    const rd = String(rq?.data?.rd ?? "");
    const due = /^\d{4}-\d{2}-\d{2}$/.test(rd) ? rd < cutDay : files.every((f) => new Date(f.created_at ?? 0) < cut);
    if (!due) continue;
    await db.storage.from("rv-docs").remove(files.map((f) => `${ref}/${f.name}`));
    done.push(ref);
  }
  return { ok: true, deleted: done };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const ct = req.headers.get("content-type") ?? "";
  try {
    if (ct.includes("application/json")) {
      const b = await req.json();
      if (b.action === "cleanup") return json(await cleanup());
      const ref = String(b.ref ?? "");
      const bk = await booking(ref);
      if (!bk) return json({ error: "notfound" }, 404);
      return json({ ok: true, slots: await present(ref), d2: bk.d2 });
    }
    const form = await req.formData();
    const ref = String(form.get("ref") ?? ""), slot = String(form.get("slot") ?? "");
    const file = form.get("file");
    if (!SLOTS.includes(slot) || !(file instanceof File)) return json({ error: "bad" }, 400);
    if (file.size <= 0 || file.size > MAX) return json({ error: "size" }, 413);
    const ext = EXT[file.type];
    if (!ext) return json({ error: "type" }, 415);
    const bk = await booking(ref);
    if (!bk) return json({ error: "notfound" }, 404);
    // one file per slot: remove an older copy with another extension, then upload
    const old = (await db.storage.from("rv-docs").list(ref, { limit: 100 })).data ?? [];
    const stale = old.filter((f) => f.name.startsWith(slot + ".") && f.name !== `${slot}.${ext}`).map((f) => `${ref}/${f.name}`);
    if (stale.length) await db.storage.from("rv-docs").remove(stale);
    const { error } = await db.storage.from("rv-docs").upload(`${ref}/${slot}.${ext}`, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: true });
    if (error) { console.error("upload failed", error.message); return json({ error: "save" }, 500); }
    return json({ ok: true, slots: await present(ref) });
  } catch (e) {
    console.error("rv-docs", String(e).slice(0, 200));
    return json({ error: "bad" }, 400);
  }
});
