import { NextResponse } from "next/server";
import { writeXuongAudit } from "@/lib/xuong/audit";
import { onBehalfOf } from "@/lib/xuong/delegation";
import { dateToMonth } from "@/lib/xuong/leave/calendar";
import { asText, isIsoDate, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { loadPeopleByUnit } from "@/lib/xuong/leave/server";
import { canXuong, getXuongToday } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Ghi nhận nghỉ đột xuất (ngoài kế hoạch) từ màn tra cứu (docs/03 mục 7). */
export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<{ employeeId?: unknown; day?: unknown; note?: unknown }>(request);
    if (!body || typeof body.employeeId !== "string" || !isIsoDate(body.day)) return jsonError(400, "Thiếu người hoặc ngày.");
    const note = asText(body.note, 500).trim();
    if (!note) return jsonError(400, "Nhập ghi chú (lý do, số đơn trên app công ty...).");
    const day = body.day as string;
    const byUnit = await loadPeopleByUnit(supabase, dateToMonth(day));
    const unitId = [...byUnit.entries()].find(([, list]) => list.some((person) => person.id === body.employeeId))?.[0];
    if (!unitId || !canXuong(actor, "leave.lookup", { unitId, today: getXuongToday() })) {
      return jsonError(403, "Người này ngoài phạm vi của bạn.");
    }
    const inserted = await supabase
      .from("lv_adhoc_logs")
      .insert({ employee_id: body.employeeId, day, note, created_by: actor.employeeId })
      .select("id")
      .single();
    if (inserted.error) return jsonError(500, inserted.error.message);
    const id = (inserted.data as { id: string }).id;
    await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "lv_adhoc_logs",
      entityId: id,
      action: "insert",
      onBehalf: onBehalfOf(actor, unitId),
      newValue: { employee_id: body.employeeId, day }
    });
    return NextResponse.json({ ok: true, id });
  });
