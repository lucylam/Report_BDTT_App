import { NextResponse } from "next/server";
import { asText, readJson } from "@/lib/xuong/leave/http";
import { getXuongToday } from "@/lib/xuong/permissions";
import { canEditWeeklyBook, weeklyVisibleTeams } from "@/lib/xuong/weekly/access";
import {
  createBookTasks,
  deleteBookTask,
  loadHistoryLedger,
  updateBookTask,
  type CreateTaskInput
} from "@/lib/xuong/weekly/bookServer";
import { jsonError, withWeekly } from "@/lib/xuong/weekly/http";
import { isProjectJpeg, isProjectPhotoUrl } from "@/lib/xuong/weekly/photo";
import { WeeklyUserError } from "@/lib/xuong/weekly/server";
import { isWeeklyTeam, type WeeklyTeamId } from "@/lib/xuong/weekly/template";
import type { WeeklyTaskKind, WeeklyTaskState } from "@/lib/xuong/weekly/types";
import type { WeeklyLedgerResponse } from "@/lib/xuong/weekly/view";
import { isIsoWeek, type IsoWeek } from "@/lib/xuong/weekly/week";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_KINDS = new Set<WeeklyTaskKind>([
  "bddk_ton",
  "scdx",
  "phat_sinh",
  "khac",
  "khmt",
  "du_an",
  "chuyen_nganh",
  "tuan_toi"
]);

const sanitizeDetail = (raw: unknown): Record<string, string> => {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k === "photo_link") {
      if (typeof v !== "string" || (v && !isProjectPhotoUrl(v) && !isProjectJpeg(v))) {
        throw new WeeklyUserError("Ảnh dự án không hợp lệ. Chọn lại ảnh hoặc nhập liên kết HTTPS.");
      }
      out[k] = v;
    } else if (k.length <= 40) {
      out[k] = asText(v, 2000);
    }
  }
  return out;
};

/** GET: Sổ lịch sử công việc đã hoàn thành trong năm (?donVi=tbdl&year=2026&kind=scdx&q=...). */
export const GET = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const params = new URL(request.url).searchParams;
    const today = getXuongToday();
    const visible = weeklyVisibleTeams(actor, today);
    const unitId = params.get("donVi") ?? visible[0];
    if (!unitId || !isWeeklyTeam(unitId) || !visible.includes(unitId as WeeklyTeamId)) {
      return jsonError(403, "Bạn không xem được sổ lịch sử của đội này.");
    }
    const yearNum = Number(params.get("year") ?? today.slice(0, 4));
    const year = Number.isInteger(yearNum) && yearNum >= 2020 && yearNum <= 2100 ? yearNum : Number(today.slice(0, 4));
    const kindParam = params.get("kind") as WeeklyTaskKind | null;
    const kind = kindParam && VALID_KINDS.has(kindParam) ? kindParam : null;
    const items = await loadHistoryLedger(supabase, unitId, { year, kind, q: params.get("q") });
    const body: WeeklyLedgerResponse = { ok: true, unitId, year, items };
    return NextResponse.json(body);
  });

/** POST: Thêm 1 hoặc nhiều công việc (hỗ trợ dán nhanh từ Excel/Zalo) vào Sổ sống của đội. */
export const POST = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{ donVi?: string; tuan?: string; items?: unknown[] }>(request);
    const unitId = body?.donVi;
    if (!isWeeklyTeam(unitId)) return jsonError(400, "Thiếu đội hợp lệ.");
    if (!canEditWeeklyBook(actor, unitId, getXuongToday())) {
      return jsonError(403, "Chỉ Đội trưởng / Tổ trưởng đội này được thêm công việc.");
    }
    const rawItems = Array.isArray(body?.items) ? body.items : [];
    if (!rawItems.length || rawItems.length > 100) return jsonError(400, "Danh sách công việc phải từ 1 đến 100 dòng.");
    const isoWeek: IsoWeek | null = isIsoWeek(body?.tuan) ? body.tuan : null;

    const inputs: CreateTaskInput[] = [];
    for (const raw of rawItems) {
      if (!raw || typeof raw !== "object") continue;
      const obj = raw as Record<string, unknown>;
      const kind = obj.kind as WeeklyTaskKind;
      if (!VALID_KINDS.has(kind)) return jsonError(400, `Loại công việc không hợp lệ: ${String(obj.kind ?? "")}`);
      inputs.push({
        kind,
        detail: sanitizeDetail(obj.detail),
        assigneeId: typeof obj.assigneeId === "string" && obj.assigneeId.trim() ? obj.assigneeId.trim() : null,
        assigneeText: asText(obj.assigneeText, 240),
        progress: Number(obj.progress ?? 0) || 0,
        statusText: asText(obj.statusText, 3000),
        closed: Boolean(obj.closed),
        reportToXuong: Boolean(obj.reportToXuong),
        repeatWeekly: Boolean(obj.repeatWeekly),
        isoWeek
      });
    }
    const tasks = await createBookTasks(supabase, actor, unitId, inputs);
    return NextResponse.json({ ok: true, tasks });
  });

/** PATCH: Cập nhật 1 dòng công việc (inline edit / % nhanh / nút "Không đổi tuần này"). */
export const PATCH = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const body = await readJson<{
      donVi?: string;
      id?: string;
      tuan?: string;
      detail?: unknown;
      assigneeId?: string | null;
      assigneeText?: unknown;
      progress?: unknown;
      statusText?: unknown;
      state?: WeeklyTaskState;
      closed?: boolean;
      reportToXuong?: boolean;
      repeatWeekly?: boolean;
      noChangeWeek?: string;
    }>(request);
    const unitId = body?.donVi;
    const id = body?.id;
    if (!isWeeklyTeam(unitId) || !id) return jsonError(400, "Thiếu đội hoặc mã công việc.");
    if (!canEditWeeklyBook(actor, unitId, getXuongToday())) {
      return jsonError(403, "Chỉ Đội trưởng / Tổ trưởng đội này được sửa công việc.");
    }
    const task = await updateBookTask(supabase, actor, unitId, id, {
      detail: body.detail !== undefined ? sanitizeDetail(body.detail) : undefined,
      assigneeId: body.assigneeId,
      assigneeText: body.assigneeText !== undefined ? asText(body.assigneeText, 240) : undefined,
      progress: body.progress !== undefined ? Number(body.progress) || 0 : undefined,
      statusText: body.statusText !== undefined ? asText(body.statusText, 3000) : undefined,
      state: body.state === "mo" || body.state === "xong" || body.state === "huy" ? body.state : undefined,
      closed: body.closed,
      reportToXuong: body.reportToXuong,
      repeatWeekly: body.repeatWeekly,
      noChangeWeek: isIsoWeek(body.noChangeWeek) ? body.noChangeWeek : undefined,
      isoWeek: isIsoWeek(body.tuan) ? body.tuan : null
    });
    return NextResponse.json({ ok: true, task });
  });

/** DELETE: Xóa (ẩn) 1 dòng công việc khỏi Sổ sống. */
export const DELETE = (request: Request): Promise<NextResponse> =>
  withWeekly(request, async ({ supabase, actor }) => {
    const params = new URL(request.url).searchParams;
    const unitId = params.get("donVi");
    const id = params.get("id");
    if (!isWeeklyTeam(unitId) || !id) return jsonError(400, "Thiếu đội hoặc mã công việc.");
    if (!canEditWeeklyBook(actor, unitId, getXuongToday())) {
      return jsonError(403, "Chỉ Đội trưởng / Tổ trưởng đội này được xóa công việc.");
    }
    await deleteBookTask(supabase, actor, unitId, id);
    return NextResponse.json({ ok: true });
  });
