import { timingSafeEqual } from "node:crypto";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import { fiScheduledChange } from "@/lib/xuong/fi/writePlan";
import { removeFiFiles } from "@/lib/xuong/fi/write";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET,
    token = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || expected.length !== token.length || !timingSafeEqual(token, expected))
    return new Response(null, { status: 403 });
  const db = await createServerSupabaseClient();
  if (!db) return new Response(null, { status: 503 });
  const mod = await db.from("app_modules").select("is_active").eq("key", "fi").single();
  if (mod.error) return new Response(null, { status: 500 });
  if (!mod.data.is_active) return Response.json({ updated: 0 });
  const today = getXuongToday();
  let cursor = "",
    updated = 0;
  for (;;) {
    const result = await db
      .from("fi_sk")
      .select("id,revision,status,completion_plan,completed_at,execution_status")
      .gt("id", cursor)
      .not("status", "in", "(completed,cancelled)")
      .order("id")
      .limit(250);
    if (result.error) return new Response(null, { status: 500 });
    for (const item of result.data) {
      const change = fiScheduledChange(item, today);
      if (!change) continue;
      const { action, ...changes } = change;
      const saved = await db.rpc("fi_write_item", {
        p_actor: null,
        p_role: null,
        p_unit: null,
        p_action: action,
        p_id: item.id,
        p_revision: item.revision,
        p_changes: {
          ...changes,
          execution_updated_at: new Date().toISOString(),
          execution_updated_by: "system"
        },
        p_reason: action,
        p_comments: { action }
      });
      if (saved.error && saved.error.code !== "40001") return new Response(null, { status: 500 });
      if (!saved.error) updated++;
    }
    if (result.data.length < 250) break;
    cursor = result.data[result.data.length - 1].id;
  }
  const pending = await db
    .from("fi_image_cleanup")
    .select("path")
    .lte("remove_after", new Date().toISOString())
    .order("remove_after")
    .limit(100);
  if (pending.error) return new Response(null, { status: 500 });
  await removeFiFiles(
    db,
    pending.data.map((i) => i.path)
  );
  return Response.json({ updated });
}
