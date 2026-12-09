import { NextResponse } from "next/server";
import { readSpreadsheetTabsReadonly } from "@/lib/google/sheets";
import { readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canSyncWeekly } from "@/lib/xuong/weekly/access";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { ingestWeeklyTabs, loadSources, WeeklyUserError } from "@/lib/xuong/weekly/server";
import { isWeeklyTeam, WEEKLY_TABS } from "@/lib/xuong/weekly/template";
import type { RawTabs } from "@/lib/xuong/weekly/types";
import type { WeeklySyncResponse } from "@/lib/xuong/weekly/view";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Nút Đồng bộ: đọc Google Sheet của đội (chỉ đọc), kiểm lỗi từng ô, lưu bản chưa gửi. Body: { donVi } */
export const POST = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{ donVi?: string }>(request);
    const unitId = body?.donVi;
    if (!isWeeklyTeam(unitId)) return jsonError(400, "Đội không hợp lệ.");
    if (!canSyncWeekly(actor, unitId, getXuongToday())) return jsonError(403, "Chỉ Đội trưởng, Tổng hợp, Quản đốc được đồng bộ.");
    const source = (await loadSources(supabase)).find((s) => s.org_unit_id === unitId);
    if (!source?.sheet_id) throw new WeeklyUserError("Đội chưa gắn Google Sheet. Quản trị nhập mã sheet ở tab Nguồn dữ liệu.", 409);
    if (!source.enabled) throw new WeeklyUserError("Nguồn Google Sheet của đội đang tắt.", 409);
    let tabs: RawTabs;
    try {
      tabs = await readSpreadsheetTabsReadonly(source.sheet_id, WEEKLY_TABS);
    } catch (error) {
      throw new WeeklyUserError(error instanceof Error ? error.message : "Không đọc được Google Sheet.", 502);
    }
    const outcome = await ingestWeeklyTabs(supabase, actor, unitId, tabs, "gsheet");
    const result: WeeklySyncResponse = {
      ok: true,
      ...outcome,
      message: outcome.blocking
        ? `Đã đọc ${outcome.rows} dòng tuần ${outcome.week.slice(6)}, còn ${outcome.blocking} lỗi chặn gửi.`
        : `Đã đọc ${outcome.rows} dòng tuần ${outcome.week.slice(6)}, không có lỗi chặn.`
    };
    return NextResponse.json(result);
  });
