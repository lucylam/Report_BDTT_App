import { NextResponse } from "next/server";
import { extractSpreadsheetId, getServiceAccountEmail } from "@/lib/google/sheets";
import { readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canEditWeeklySources, canViewXuongWeekly, weeklyVisibleTeams } from "@/lib/xuong/weekly/access";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { loadSources, loadWeeklyTeams, saveSource } from "@/lib/xuong/weekly/server";
import { isWeeklyTeam } from "@/lib/xuong/weekly/template";
import type { WeeklySourcesResponse } from "@/lib/xuong/weekly/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Nguồn Google Sheet của 3 đội: Quản trị sửa; Đội trưởng, Tổng hợp, QĐ xem trạng thái đồng bộ. */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const today = getXuongToday();
    const canEdit = canEditWeeklySources(actor, today);
    const visible = weeklyVisibleTeams(actor, today);
    if (!canEdit && !canViewXuongWeekly(actor, today) && !visible.length) return jsonError(403, "Bạn không xem được nguồn dữ liệu.");
    const [teams, sources, email] = await Promise.all([loadWeeklyTeams(supabase), loadSources(supabase), getServiceAccountEmail()]);
    const body: WeeklySourcesResponse = {
      ok: true,
      canEdit,
      serviceAccountEmail: email,
      sources: teams
        .filter((team) => canEdit || canViewXuongWeekly(actor, today) || visible.includes(team.id as never))
        .map((team) => {
          const s = sources.find((x) => x.org_unit_id === team.id);
          return {
            unitId: team.id,
            unitName: team.name,
            // Admin chỉ thấy cấu hình + số lỗi, không thấy nội dung báo cáo.
            sheetId: canEdit || canViewXuongWeekly(actor, today) ? s?.sheet_id ?? null : s?.sheet_id ? "(đã gắn)" : null,
            enabled: s?.active ?? false,
            lastSyncAt: s?.last_sync_at ?? null,
            lastStatus: s?.last_status ?? null,
            lastErrorCount: s?.last_errors?.filter((e) => e.level === "error").length ?? 0
          };
        })
    };
    return NextResponse.json(body);
  });

/** Body: { donVi, sheet (link hoặc mã; trống = gỡ), enabled } */
export const PUT = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    if (!canEditWeeklySources(actor, getXuongToday())) return jsonError(403, "Chỉ Quản trị cấu hình được sửa nguồn dữ liệu.");
    const body = await readJson<{ donVi?: string; sheet?: string; enabled?: boolean }>(request);
    if (!isWeeklyTeam(body?.donVi)) return jsonError(400, "Đội không hợp lệ.");
    const text = typeof body?.sheet === "string" ? body.sheet.trim() : "";
    const sheetId = text ? extractSpreadsheetId(text) : null;
    if (text && !sheetId) return jsonError(400, "Link hoặc mã Google Sheet không hợp lệ.");
    await saveSource(supabase, actor, body.donVi, sheetId, body?.enabled !== false);
    return NextResponse.json({ ok: true });
  });
