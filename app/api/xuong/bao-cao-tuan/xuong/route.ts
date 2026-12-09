import { NextResponse } from "next/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canViewXuongWeekly, weeklyPermissions } from "@/lib/xuong/weekly/access";
import { computeXuongWeek } from "@/lib/xuong/weekly/compute";
import { currentIsoWeek, jsonError, weekFromQuery, withWeekly } from "@/lib/xuong/weekly/http";
import {
  buildTeamView,
  loadEmployeeNameMap,
  loadHistoryReports,
  loadHolidaySet,
  loadReportsForWeek,
  loadWeekList,
  loadWeeklyTeams,
  storedOf
} from "@/lib/xuong/weekly/server";
import { WEEKLY_TEAM_IDS } from "@/lib/xuong/weekly/template";
import type { WeeklyXuongResponse, XuongTeamCard } from "@/lib/xuong/weekly/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tổng quan Xưởng (docs/07 mục 2): tự cộng từ báo cáo các đội ĐÃ GỬI của tuần. ?tuan=2026-W49 */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const today = getXuongToday();
    if (!canViewXuongWeekly(actor, today)) return jsonError(403, "Tổng quan Xưởng dành cho Quản đốc, Tổng hợp và Đội trưởng.");
    const weekParam = weekFromQuery(new URL(request.url).searchParams.get("tuan"));
    if (weekParam === "invalid") return jsonError(400, "Tuần không hợp lệ (yyyy-Www).");
    const currentWeek = currentIsoWeek();
    const [teams, weekList, names, holidays] = await Promise.all([
      loadWeeklyTeams(supabase),
      loadWeekList(supabase, WEEKLY_TEAM_IDS),
      loadEmployeeNameMap(supabase),
      loadHolidaySet(supabase)
    ]);
    // Mặc định: tuần gần nhất có báo cáo (thường tuần trước khi đang đầu tuần).
    const week = weekParam ?? weekList.find((w) => w <= currentWeek) ?? currentWeek;
    const [reports, history] = await Promise.all([
      loadReportsForWeek(supabase, week),
      loadHistoryReports(supabase, WEEKLY_TEAM_IDS, week)
    ]);
    const inputs = teams.map((team) => {
      const report = reports.find((r) => r.org_unit_id === team.id) ?? null;
      const view = buildTeamView(week, report, history, holidays);
      return {
        unitId: team.id,
        name: team.name,
        status: report?.status ?? null,
        sentAt: report?.sent_at ?? null,
        lateMinutes: report?.late_minutes ?? null,
        view,
        data: storedOf(report)?.data ?? null
      };
    });
    const cards: XuongTeamCard[] = inputs.map((t) => ({
      unitId: t.unitId,
      name: t.name,
      status: t.status,
      sentAt: t.sentAt,
      lateMinutes: t.lateMinutes,
      bddkPct: t.view && t.data?.info.pmPlanned !== null ? t.view.bddk.pct : null,
      paceLabel: t.view?.bddk.pace.label ?? null,
      paceTone: t.view?.bddk.pace.tone ?? null,
      scdxPct: t.view?.scdx.pct ?? null,
      notOk: t.view?.notOk.length ?? 0,
      backlog: t.view?.backlog.open.length ?? 0,
      cutoff: t.view?.bddk.cutoff ?? null
    }));
    const body: WeeklyXuongResponse = {
      ok: true,
      week,
      currentWeek,
      weeks: [...new Set([currentWeek, week, ...weekList])].sort().reverse(),
      permissions: weeklyPermissions(actor, actor.unitId ?? "", today),
      teams: cards,
      view: computeXuongWeek(week, inputs),
      names
    };
    return NextResponse.json(body);
  });
