import { NextResponse } from "next/server";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canSyncWeekly } from "@/lib/xuong/weekly/access";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { ingestWeeklyTabs } from "@/lib/xuong/weekly/server";
import { isWeeklyTeam } from "@/lib/xuong/weekly/template";
import type { WeeklySyncResponse } from "@/lib/xuong/weekly/view";
import { MAX_WEEKLY_XLSX_BYTES, readWeeklyXlsx } from "@/lib/xuong/weekly/xlsx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Dự phòng khi sheet chưa chia sẻ: tải file .xlsx cùng mẫu (Tệp → Tải xuống → .xlsx). Form: donVi, file. */
export const POST = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return jsonError(400, "Không đọc được file gửi lên.");
    }
    const unitId = form.get("donVi");
    const file = form.get("file");
    if (!isWeeklyTeam(unitId)) return jsonError(400, "Đội không hợp lệ.");
    if (!canSyncWeekly(actor, unitId, getXuongToday())) return jsonError(403, "Chỉ Đội trưởng, Tổng hợp, Quản đốc được tải dữ liệu.");
    if (!(file instanceof File) || !/\.xlsx?$/i.test(file.name)) return jsonError(400, "Chọn file Excel (.xlsx hoặc .xls) theo mẫu chung.");
    if (file.size > MAX_WEEKLY_XLSX_BYTES) return jsonError(413, "File quá 5 MB.");
    let tabs;
    try {
      tabs = readWeeklyXlsx(new Uint8Array(await file.arrayBuffer()));
    } catch {
      return jsonError(400, "File không phải Excel (.xlsx, .xls) hợp lệ.");
    }
    const outcome = await ingestWeeklyTabs(supabase, actor, unitId, tabs, "xlsx");
    const result: WeeklySyncResponse = {
      ok: true,
      ...outcome,
      message: outcome.blocking
        ? `Đã đọc ${outcome.rows} dòng tuần ${outcome.week.slice(6)}, còn ${outcome.blocking} lỗi chặn gửi.`
        : `Đã đọc ${outcome.rows} dòng tuần ${outcome.week.slice(6)}, không có lỗi chặn.`
    };
    return NextResponse.json(result);
  });
