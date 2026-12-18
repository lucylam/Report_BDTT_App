import { NextResponse } from "next/server";
import { asText, readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import {
  canApproveXuongWeekly,
  canComposeXuongWeekly,
  canViewXuongWeekly,
  weeklyPermissions,
  type XuongWeeklyAction
} from "@/lib/xuong/weekly/access";
import { computeXuongWeek } from "@/lib/xuong/weekly/compute";
import { WORKSHOP_HISTORY_UNIT, withWorkshopHistory } from "@/lib/xuong/weekly/workshopHistory";
import { currentIsoWeek, jsonError, weekFromQuery, withWeekly } from "@/lib/xuong/weekly/http";
import { applyPrAction, loadPrReport, savePrDraft } from "@/lib/xuong/weekly/prServer";
import {
  buildTeamView,
  loadEmployeeNameMap,
  loadHistoryReports,
  loadYearScdxSamples,
  loadHolidaySet,
  loadReportsForWeek,
  loadWeekList,
  loadWeeklyTeams,
  loadWorkshopHistory,
  storedOf
} from "@/lib/xuong/weekly/server";
import { WEEKLY_TEAM_IDS } from "@/lib/xuong/weekly/template";
import type { WeeklyXuongResponse, XuongTeamCard } from "@/lib/xuong/weekly/view";
import { isIsoWeek } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const dashboardApprover = () => process.env.BDTT_WEEKLY_DASHBOARD_APPROVER_ID?.trim();

/** Tổng quan Xưởng (docs/07 mục 2): tự cộng từ báo cáo các đội ĐÃ GỬI của tuần + bản soạn pr_reports. */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const today = getXuongToday();
    const approverId = dashboardApprover();
    if (!canViewXuongWeekly(actor, today, approverId)) return jsonError(403, "Tổng quan Xưởng dành cho Quản đốc, Tổng hợp và Đội trưởng.");
    const weekParam = weekFromQuery(new URL(request.url).searchParams.get("tuan"));
    if (weekParam === "invalid") return jsonError(400, "Tuần không hợp lệ (yyyy-Www).");
    const currentWeek = currentIsoWeek();
    const [teams, weekList, names, holidays] = await Promise.all([
      loadWeeklyTeams(supabase),
      loadWeekList(supabase, [...WEEKLY_TEAM_IDS, WORKSHOP_HISTORY_UNIT]),
      loadEmployeeNameMap(supabase),
      loadHolidaySet(supabase)
    ]);
    const week = weekParam ?? weekList.find((w) => w <= currentWeek) ?? currentWeek;
    const [reports, history, prReport, annualScdx, workshopHistory] = await Promise.all([
      loadReportsForWeek(supabase, week),
      loadHistoryReports(supabase, WEEKLY_TEAM_IDS, week),
      loadPrReport(supabase, week, names),
      loadYearScdxSamples(supabase, week),
      loadWorkshopHistory(supabase, week)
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
      permissions: weeklyPermissions(actor, actor.unitId ?? "", today, approverId),
      teams: cards,
      view: withWorkshopHistory(computeXuongWeek(week, inputs, annualScdx), workshopHistory, annualScdx),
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
    const approverId = dashboardApprover();
    if (!canComposeXuongWeekly(actor, today, approverId)) return jsonError(403, "Bạn không có quyền chỉnh sửa báo cáo tuần Xưởng.");
    const canQd = canApproveXuongWeekly(actor, today, approverId);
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
    const approverId = dashboardApprover();
    const allowed = action === "chuyen_qd" ? canComposeXuongWeekly(actor, today, approverId) : canApproveXuongWeekly(actor, today, approverId);
    if (!allowed) {
      return jsonError(403, action === "chuyen_qd" ? "Chỉ Tổng hợp hoặc QĐ được chuyển duyệt." : "Chỉ Quản đốc / PQĐ được duyệt hoặc trả lại.");
    }
    let snapshotPayload: Record<string, unknown> = {};
    if (action === "duyet") {
      const [teams, reports, history, holidays, annualScdx, workshopHistory] = await Promise.all([
        loadWeeklyTeams(supabase),
        loadReportsForWeek(supabase, week),
        loadHistoryReports(supabase, WEEKLY_TEAM_IDS, week),
        loadHolidaySet(supabase),
        loadYearScdxSamples(supabase, week),
        loadWorkshopHistory(supabase, week)
      ]);
      const inputs = teams.map((team) => {
        const report = reports.find((r) => r.org_unit_id === team.id) ?? null;
        return {
          unitId: team.id,
          name: team.name,
          status: report?.status ?? null,
          sentAt: report?.sent_at ?? null,
          lateMinutes: report?.late_minutes ?? null,
          view: buildTeamView(week, report, history, holidays),
          data: storedOf(report)?.data ?? null
        };
      });
      snapshotPayload = { week, view: withWorkshopHistory(computeXuongWeek(week, inputs, annualScdx), workshopHistory, annualScdx) };
    }
    await applyPrAction(supabase, actor, week, action, snapshotPayload);
    return NextResponse.json({ ok: true });
  });
