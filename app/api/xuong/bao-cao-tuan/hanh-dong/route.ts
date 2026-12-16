import { NextResponse } from "next/server";
import { asText, readJson } from "@/lib/xuong/leave/http";
import { notifyEmployees } from "@/lib/xuong/notify";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canReceiveWeekly, canSendWeekly, weeklyTransitionError, type WeeklyAction } from "@/lib/xuong/weekly/access";
import { compileLiveBookForWeek } from "@/lib/xuong/weekly/bookServer";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { applyWeeklyAction, loadDeadlineConfig, loadHistoryReports, loadReport } from "@/lib/xuong/weekly/server";
import { isWeeklyTeam } from "@/lib/xuong/weekly/template";
import type { WeeklyStored } from "@/lib/xuong/weekly/types";
import { weeklyNotice } from "@/lib/xuong/weekly/notify";
import { isIsoWeek, shiftWeek, weekMonday } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ACTIONS: readonly WeeklyAction[] = ["submit", "reopen", "seen"];

/**
 * Gửi QĐ / Cập nhật (mở lại sau khi gửi) — chỉ Đội trưởng · Đã xem — QĐ, PQĐ (không phải bước duyệt).
 * Body: { donVi, tuan, action, lyDo? } — lyDo: nội dung cập nhật (không bắt buộc).
 */
export const POST = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{ donVi?: string; tuan?: string; action?: string; lyDo?: unknown }>(request);
    const unitId = body?.donVi;
    const week = body?.tuan;
    const action = body?.action as WeeklyAction | undefined;
    if (!isWeeklyTeam(unitId) || !isIsoWeek(week) || !action || !ACTIONS.includes(action)) {
      return jsonError(400, "Thiếu đội, tuần hoặc thao tác.");
    }
    const today = getXuongToday();
    const allowed = action === "seen" ? canReceiveWeekly(actor, today) : canSendWeekly(actor, unitId, today);
    if (!allowed) {
      if (action === "seen") return NextResponse.json({ ok: true, skipped: true });
      return jsonError(403, action === "submit" ? "Chỉ Đội trưởng đội này được gửi báo cáo." : "Chỉ Đội trưởng đội này được cập nhật báo cáo đã gửi.");
    }
    let report = await loadReport(supabase, unitId, week);
    if (!report && action === "submit") {
      const inserted = await supabase
        .from("wr_reports")
        .upsert(
          {
            org_unit_id: unitId,
            iso_week: week,
            week_start: weekMonday(week),
            source: "web",
            created_by: actor.employeeId,
            updated_by: actor.employeeId
          },
          { onConflict: "org_unit_id,iso_week" }
        )
        .select("id")
        .single();
      if (inserted.error) return jsonError(500, inserted.error.message);
      report = await loadReport(supabase, unitId, week);
    }
    if (!report) return jsonError(404, "Tuần này chưa có báo cáo. Nhập số liệu hoặc bấm Đồng bộ trước.");

    let overrideStored: WeeklyStored | undefined;
    let blocking = report.error_count;
    if (action === "submit" && (report.source === "web" || !report.data)) {
      const history = await loadHistoryReports(supabase, [unitId], week, 2);
      const prevReport = history.find((h) => h.iso_week === shiftWeek(week, -1)) ?? history[0] ?? null;
      const live = await compileLiveBookForWeek({ supabase, unitId, week, report, prevReport });
      overrideStored = { data: live.data, issues: live.issues };
      blocking = live.issues.filter((i) => i.level === "error").length;
    }

    // Đã xem: chỉ ghi lần đầu sau mỗi lần gửi.
    if (action === "seen" && (report.received_at || (report.status !== "pending" && report.status !== "approved"))) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    const reason = asText(body?.lyDo, 1000);
    const problem = weeklyTransitionError(action, report.status, { blocking });
    if (problem) return jsonError(409, problem);
    const resubmit = action === "submit" && Boolean(report.sent_at);
    await applyWeeklyAction(supabase, actor, report, action, reason, await loadDeadlineConfig(supabase), overrideStored);
    if (action !== "reopen") {
      const team = await supabase.from("core_org_units").select("name").eq("id", unitId).maybeSingle();
      const notice = weeklyNotice({
        kind: action === "seen" ? "seen" : resubmit ? "resubmitted" : "submitted",
        unitId,
        teamName: (team.data as { name?: string } | null)?.name ?? unitId,
        week,
        actorName: actor.fullName,
        note: resubmit ? report.reopen_reason : null
      });
      const notifyError =
        action === "seen"
          ? await notifyEmployees(supabase, {
              employeeIds: [report.sent_by],
              roles: [{ role: "unit_head", scopeUnitId: unitId }],
              excludeId: actor.employeeId,
              entityId: report.id,
              notice
            })
          : await notifyEmployees(supabase, {
              roles: [{ role: "manager" }, { role: "deputy_manager" }],
              excludeId: actor.employeeId,
              entityId: report.id,
              notice
            });
      if (notifyError) console.error("[bao-cao-tuan] gửi thông báo lỗi:", notifyError);
    }
    return NextResponse.json({ ok: true });
  });
