import { NextResponse } from "next/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import { weeklyPermissions, weeklySentOnly, weeklyVisibleTeams } from "@/lib/xuong/weekly/access";
import { compileLiveBookForWeek, loadUnitMembers } from "@/lib/xuong/weekly/bookServer";
import { computeTeamWeek } from "@/lib/xuong/weekly/compute";
import { currentIsoWeek, jsonError, weekFromQuery, withWeekly } from "@/lib/xuong/weekly/http";
import {
  buildTeamView,
  historyInputs,
  loadDeadlineConfig,
  loadEmployeeNameMap,
  loadHistoryReports,
  loadHolidaySet,
  loadReport,
  loadReportAudit,
  loadSentWeekList,
  loadSources,
  loadWeekList,
  loadWeeklyTeams,
  storedOf,
  toHistoryItem,
  toReportMeta,
  toSourceInfo
} from "@/lib/xuong/weekly/server";
import { SPECIALTY_TITLES, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import { isWeeklyLocked } from "@/lib/xuong/weekly/types";
import type { WeeklyTeamResponse } from "@/lib/xuong/weekly/view";
import { shiftWeek, weekDeadline } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Báo cáo tuần một đội (docs/06 + Hướng 1 sổ sống): nhập trực tiếp + dashboard + chi tiết + lịch sử. */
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
    /** CBCNV (17/12/2026): chỉ xem tuần Đội trưởng đã gửi; không thấy bản đang soạn. */
    const sentOnly = weeklySentOnly(actor, unitId, today);
    const [teams, weeksOfUnit, names, holidays, deadline, sources, members] = await Promise.all([
      loadWeeklyTeams(supabase),
      sentOnly ? loadSentWeekList(supabase, unitId) : loadWeekList(supabase, [unitId]),
      loadEmployeeNameMap(supabase),
      loadHolidaySet(supabase),
      loadDeadlineConfig(supabase),
      loadSources(supabase),
      loadUnitMembers(supabase, unitId)
    ]);
    if (sentOnly && !weeksOfUnit.length) return jsonError(403, "Đội trưởng chưa gửi báo cáo tuần nào.");
    const week = weekParam ?? (sentOnly ? (weeksOfUnit.find((w) => w <= currentWeek) ?? weeksOfUnit[0]) : currentWeek);
    if (sentOnly && !weeksOfUnit.includes(week)) return jsonError(403, "Đội trưởng chưa gửi báo cáo tuần này.");
    const [report, previous] = await Promise.all([loadReport(supabase, unitId, week), loadHistoryReports(supabase, [unitId], week)]);
    if (sentOnly && (!report || !isWeeklyLocked(report.status))) return jsonError(403, "Đội trưởng chưa gửi báo cáo tuần này.");
    const history = sentOnly ? previous.filter((h) => isWeeklyLocked(h.status)) : previous;
    const prevReport = history.find((h) => h.iso_week === shiftWeek(week, -1)) ?? history[0] ?? null;

    const locked = Boolean(report && isWeeklyLocked(report.status));
    const useLiveBook = !locked && (!report || report.source === "web" || Boolean(report.bddk_groups));

    let data = storedOf(report)?.data ?? null;
    let issues = storedOf(report)?.issues ?? [];
    let view = buildTeamView(week, report, history, holidays);
    let bddkGroups = data?.bddkGroups;
    let nextWeekLeaves = data?.nextWeekLeaves;
    let tasks: WeeklyTeamResponse["tasks"];

    if (useLiveBook) {
      const live = await compileLiveBookForWeek({ supabase, unitId, week, report, prevReport });
      data = live.data;
      issues = live.issues;
      bddkGroups = live.bddkGroups;
      nextWeekLeaves = live.nextWeekLeaves;
      tasks = live.tasks;
      view = computeTeamWeek({
        week,
        data: live.data,
        issues: live.issues,
        status: report?.status ?? "draft",
        history: historyInputs(history.filter((h) => h.org_unit_id === unitId)),
        holidays
      });
    }

    const weeks = sentOnly ? weeksOfUnit : [...new Set([currentWeek, week, ...weeksOfUnit])].sort().reverse();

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
      data,
      issues,
      view,
      history: history.map(toHistoryItem),
      audit: report ? await loadReportAudit(supabase, report.id, names) : [],
      source: toSourceInfo(sources.find((s) => s.org_unit_id === unitId)),
      names,
      bddkGroups,
      tasks,
      nextWeekLeaves,
      members
    };
    return NextResponse.json(body);
  });
