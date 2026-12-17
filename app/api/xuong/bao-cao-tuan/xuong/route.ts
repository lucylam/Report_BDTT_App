import type { SupabaseClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { asText, readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import {
  canApproveXuongWeekly,
  canComposeXuongWeekly,
  canReadApprovedXuongWeekly,
  canViewXuongWeekly,
  weeklyPermissions,
  type XuongWeeklyAction
} from "@/lib/xuong/weekly/access";
import { composeXuongSnapshot, snapshotTeams } from "@/lib/xuong/weekly/compute";
import { currentIsoWeek, jsonError, weekFromQuery, withWeekly } from "@/lib/xuong/weekly/http";
import { applyPrAction, loadApprovedPrWeeks, loadPrReport, savePrDraft } from "@/lib/xuong/weekly/prServer";
import {
  loadEmployeeNameMap,
  loadHolidaySet,
  loadReportsForWeek,
  loadSentWeekNumbers,
  loadWeekList,
  loadWeeklyTeams,
  storedOf
} from "@/lib/xuong/weekly/server";
import { WEEKLY_TEAM_IDS } from "@/lib/xuong/weekly/template";
import type { WeeklyTeamRef, WeeklyXuongResponse } from "@/lib/xuong/weekly/view";
import { isIsoWeek, type IsoWeek } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dùng cùng cách tổng hợp cho xem trước và chốt, kể cả khi thiếu đội. */
const currentSnapshot = async (supabase: SupabaseClient, teams: readonly WeeklyTeamRef[], week: IsoWeek) => {
  const [reports, history, holidays] = await Promise.all([
    loadReportsForWeek(supabase, week),
    loadSentWeekNumbers(supabase, week),
    loadHolidaySet(supabase)
  ]);
  return composeXuongSnapshot(week, teams, reports.map((r) => ({
    unitId: r.org_unit_id,
    status: r.status,
    sentAt: r.sent_at,
    lateMinutes: r.late_minutes,
    stored: storedOf(r)
  })), history, holidays);
};

/** Tổng quan Xưởng (docs/07 mục 2): tự cộng từ báo cáo các đội ĐÃ GỬI của tuần + bản soạn pr_reports. */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const today = getXuongToday();
    if (!canReadApprovedXuongWeekly(actor, today)) return jsonError(403, "Bạn không có quyền xem báo cáo Xưởng.");
    /** CBCNV (17/12/2026): chỉ đọc, chỉ tuần Quản đốc đã duyệt & chốt; số liệu lấy từ bản chốt. */
    const approvedOnly = !canViewXuongWeekly(actor, today);
    const weekParam = weekFromQuery(new URL(request.url).searchParams.get("tuan"));
    if (weekParam === "invalid") return jsonError(400, "Tuần không hợp lệ (yyyy-Www).");
    const currentWeek = currentIsoWeek();
    const [teams, weekList, names] = await Promise.all([
      loadWeeklyTeams(supabase),
      approvedOnly ? loadApprovedPrWeeks(supabase) : loadWeekList(supabase, WEEKLY_TEAM_IDS),
      loadEmployeeNameMap(supabase)
    ]);
    if (approvedOnly && !weekList.length) return jsonError(403, "Chưa có báo cáo Xưởng nào được Quản đốc duyệt.");
    const week = weekParam ?? weekList.find((w) => w <= currentWeek) ?? (approvedOnly ? weekList[0] : currentWeek);
    if (approvedOnly && !weekList.includes(week)) return jsonError(403, "Báo cáo Xưởng tuần này chưa được Quản đốc duyệt.");
    const record = await loadPrReport(supabase, week, names);
    const prReport = record?.report ?? null;
    if (approvedOnly && prReport?.status !== "da_gui") return jsonError(403, "Báo cáo Xưởng tuần này chưa được Quản đốc duyệt.");
    if (prReport?.status === "da_gui" && !record?.snapshot) {
      return jsonError(409, "Không tìm thấy bản chốt. Liên hệ người tổng hợp để kiểm tra.");
    }
    const snapshot = record?.snapshot ?? (await currentSnapshot(supabase, teams, week));
    const body: WeeklyXuongResponse = {
      ok: true,
      week,
      currentWeek,
      weeks: approvedOnly ? weekList : [...new Set([currentWeek, week, ...weekList])].sort().reverse(),
      permissions: weeklyPermissions(actor, actor.unitId ?? "", today),
      teams: snapshotTeams(snapshot, teams),
      view: snapshot.view,
      prReport,
      names
    };
    return NextResponse.json(body);
  });

/** PUT: Tổng hợp / QĐ lưu câu chữ tồn đọng, điểm nổi bật, nhận xét Quản đốc (pr_reports). */
export const PUT = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{ tuan?: string; backlogText?: unknown; highlights?: unknown; qdComment?: unknown }>(request);
    const week = body?.tuan;
    if (!isIsoWeek(week)) return jsonError(400, "Thiếu tuần hợp lệ.");
    const today = getXuongToday();
    if (!canComposeXuongWeekly(actor, today)) return jsonError(403, "Chỉ Tổng hợp hoặc Quản đốc/PQĐ được soạn báo cáo Xưởng.");
    const canQd = canApproveXuongWeekly(actor, today);
    await savePrDraft(supabase, actor, week, {
      backlogText: body?.backlogText !== undefined ? asText(body.backlogText, 4000) : undefined,
      highlights: body?.highlights !== undefined ? asText(body.highlights, 4000) : undefined,
      qdComment: canQd && body?.qdComment !== undefined ? asText(body.qdComment, 4000) : undefined
    });
    return NextResponse.json({ ok: true });
  });

const PR_ACTIONS: readonly XuongWeeklyAction[] = ["chuyen_qd", "duyet", "tra_lai"];

/** POST: Chuyển Quản đốc (Tổng hợp) / Duyệt chốt / Trả lại (Quản đốc, PQĐ). */
export const POST = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{ tuan?: string; action?: string }>(request);
    const week = body?.tuan;
    const action = body?.action as XuongWeeklyAction | undefined;
    if (!isIsoWeek(week) || !action || !PR_ACTIONS.includes(action)) return jsonError(400, "Thiếu tuần hoặc thao tác hợp lệ.");
    const today = getXuongToday();
    const allowed = action === "chuyen_qd" ? canComposeXuongWeekly(actor, today) : canApproveXuongWeekly(actor, today);
    if (!allowed) {
      return jsonError(403, action === "chuyen_qd" ? "Chỉ Tổng hợp hoặc QĐ được chuyển duyệt." : "Chỉ Quản đốc / PQĐ được duyệt hoặc trả lại.");
    }
    let snapshotPayload: Record<string, unknown> = {};
    if (action === "duyet") {
      const teams = await loadWeeklyTeams(supabase);
      snapshotPayload = { week, ...(await currentSnapshot(supabase, teams, week)) };
    }
    await applyPrAction(supabase, actor, week, action, snapshotPayload);
    return NextResponse.json({ ok: true });
  });
