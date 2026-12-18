import { NextResponse } from "next/server";
import { asText, readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canEditWeeklyBook } from "@/lib/xuong/weekly/access";
import { saveWeeklyNumbers } from "@/lib/xuong/weekly/bookServer";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { isWeeklyTeam } from "@/lib/xuong/weekly/template";
import type { WeeklyBddkGroupRow } from "@/lib/xuong/weekly/types";
import { isIsoWeek } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const asNullableInt = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
};

/** Lưu tự động số liệu tuần (BDĐK theo Tổ chuyên môn, SCĐX tuần, nhận xét/đề xuất, lũy kế tháng). */
export const PUT = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{
      donVi?: string;
      tuan?: string;
      cutoffDate?: unknown;
      bddkGroups?: unknown;
      pmPlanned?: unknown;
      pmDone?: unknown;
      pmWeekDone?: unknown;
      pmNote?: unknown;
      cmTotal?: unknown;
      cmPassed?: unknown;
      cmFailed?: unknown;
      cmMonitoring?: unknown;
      comment?: unknown;
      proposal?: unknown;
      proposalToWorkshop?: unknown;
      monthUpdates?: unknown;
    }>(request);

    const unitId = body?.donVi;
    const week = body?.tuan;
    if (!isWeeklyTeam(unitId) || !isIsoWeek(week)) return jsonError(400, "Thiếu đội hoặc tuần hợp lệ.");
    if (!canEditWeeklyBook(actor, unitId, getXuongToday())) {
      return jsonError(403, "Chỉ Đội trưởng / Tổ trưởng đội này được cập nhật số liệu tuần.");
    }

    if (body && "pmPlanned" in body && [body.pmPlanned, body.pmDone, body.pmWeekDone].some(v =>
      v !== null && v !== undefined && v !== "" && (typeof v !== "number" || !Number.isSafeInteger(v) || v < 0))) {
      return jsonError(400, "Số liệu BDĐK phải là số nguyên không âm.");
    }
    const rawGroups = Array.isArray(body?.bddkGroups) ? body.bddkGroups : [];
    const bddkGroups: WeeklyBddkGroupRow[] = rawGroups
      .filter((g): g is Record<string, unknown> => Boolean(g && typeof g === "object"))
      .map((g) => ({
        code: asText(g.code, 40),
        name: asText(g.name, 160),
        kh: asNullableInt(g.kh) ?? 0,
        thTuan: asNullableInt(g.thTuan) ?? 0,
        thThang: asNullableInt(g.thThang) ?? 0,
        lyDo: asText(g.lyDo, 500),
        ghiChu: asText(g.ghiChu, 500)
      }))
      .filter((g) => Boolean(g.code));

    const cutoffRaw = asText(body?.cutoffDate, 20);
    const cutoffDate = /^\d{4}-\d{2}-\d{2}$/.test(cutoffRaw) ? cutoffRaw : null;

    const rawMonths = Array.isArray(body?.monthUpdates) ? body.monthUpdates : undefined;
    const monthUpdates = rawMonths
      ?.filter((m): m is Record<string, unknown> => Boolean(m && typeof m === "object"))
      .map((m) => ({
        month: asText(m.month, 10),
        planned: asNullableInt(m.planned) ?? 0,
        done: asNullableInt(m.done) ?? 0
      }));

    const saved = await saveWeeklyNumbers(supabase, actor, unitId, week, {
      cutoffDate,
      bddkGroups,
      ...(body && "pmPlanned" in body ? {
        totals: {
          pmPlanned: asNullableInt(body.pmPlanned),
          pmDone: asNullableInt(body.pmDone),
          pmWeekDone: asNullableInt(body.pmWeekDone),
          pmNote: asText(body.pmNote, 3000)
        }
      } : {}),
      cmTotal: asNullableInt(body?.cmTotal),
      cmPassed: asNullableInt(body?.cmPassed),
      cmFailed: asNullableInt(body?.cmFailed),
      cmMonitoring: asNullableInt(body?.cmMonitoring),
      comment: asText(body?.comment, 3000),
      proposal: asText(body?.proposal, 3000),
      proposalToWorkshop: Boolean(body?.proposalToWorkshop),
      monthUpdates
    });
    return NextResponse.json({ ok: true, reportId: saved.reportId });
  });
