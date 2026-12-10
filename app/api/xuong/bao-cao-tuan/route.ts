import { NextResponse } from "next/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import { weeklyPermissions, weeklyVisibleTeams } from "@/lib/xuong/weekly/access";
import { currentIsoWeek, jsonError, weekFromQuery, withWeekly } from "@/lib/xuong/weekly/http";
import {
  buildTeamView,
  loadDeadlineConfig,
  loadEmployeeNameMap,
  loadHistoryReports,
  loadHolidaySet,
  loadReport,
  loadReportAudit,
  loadSources,
  loadWeekList,
  loadWeeklyTeams,
  storedOf,
  toHistoryItem,
  toReportMeta,
  toSourceInfo
} from "@/lib/xuong/weekly/server";
import { SPECIALTY_TITLES, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { WeeklyTeamResponse } from "@/lib/xuong/weekly/view";
import { weekDeadline } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Báo cáo tuần một đội (docs/06): dashboard + chi tiết + lịch sử. ?donVi=tbch&tuan=2026-W50 */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const params = new URL(request.url).searchParams;
    const today = getXuongToday();
    const visible = weeklyVisibleTeams(actor, today);
    if (!visible.length) {
      return jsonError(403, "Đơn vị của bạn không lập báo cáo tuần. Theo mẫu hiện tại chỉ 3 đội lập báo cáo tuần gửi Quản đốc.");
    }
    const asked = params.get("donVi");
    if (asked && !visible.includes(asked as WeeklyTeamId)) return jsonError(403, "Bạn không xem được báo cáo của đội này.");
    const unitId: WeeklyTeamId =
      (asked as WeeklyTeamId | null) ?? (visible.includes(actor.unitId as WeeklyTeamId) ? (actor.unitId as WeeklyTeamId) : visible[0]);
    const weekParam = weekFromQuery(params.get("tuan"));
    if (weekParam === "invalid") return jsonError(400, "Tuần không hợp lệ (yyyy-Www).");

    const currentWeek = currentIsoWeek();
    const [teams, weeksOfUnit, names, holidays, deadline, sources] = await Promise.all([
      loadWeeklyTeams(supabase),
      loadWeekList(supabase, [unitId]),
      loadEmployeeNameMap(supabase),
      loadHolidaySet(supabase),
      loadDeadlineConfig(supabase),
      loadSources(supabase)
    ]);
    const week =
      weekParam ?? (weeksOfUnit.includes(currentWeek) ? currentWeek : weeksOfUnit.find((w) => w < currentWeek) ?? weeksOfUnit[0] ?? currentWeek);
    const [report, history] = await Promise.all([loadReport(supabase, unitId, week), loadHistoryReports(supabase, [unitId], week)]);
    const stored = storedOf(report);
    const weeks = [...new Set([currentWeek, week, ...weeksOfUnit])].sort().reverse();

    const body: WeeklyTeamResponse = {
      ok: true,
      teams: teams.filter((team) => visible.includes(team.id as WeeklyTeamId)),
      unitId,
      week,
      currentWeek,
      weeks,
      deadline: weekDeadline(week, deadline.weekday, deadline.time),
      permissions: weeklyPermissions(actor, unitId, today),
      specialtyTitle: SPECIALTY_TITLES[unitId],
      report: report ? toReportMeta(report, names) : null,
      data: stored?.data ?? null,
      issues: stored?.issues ?? [],
      view: buildTeamView(week, report, history, holidays),
      history: history.map(toHistoryItem),
      audit: report ? await loadReportAudit(supabase, report.id, names) : [],
      source: toSourceInfo(sources.find((s) => s.org_unit_id === unitId)),
      names
    };
    return NextResponse.json(body);
  });
