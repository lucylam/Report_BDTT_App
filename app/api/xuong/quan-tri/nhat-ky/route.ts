import { NextResponse } from "next/server";
import { auditActorLabel } from "@/lib/xuong/delegation";
import { getXuongContext } from "@/lib/xuong/actor";
import { canXuong, getXuongToday, hasXuongRole, isXuongManager } from "@/lib/xuong/permissions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const jsonError = (status: number, error: string): NextResponse =>
  NextResponse.json({ ok: false, error }, { status });

const isActiveOn = (
  row: { readonly valid_from: string; readonly valid_to: string | null },
  today: string
): boolean => row.valid_from <= today && (row.valid_to === null || row.valid_to >= today);

export const GET = async (request: Request): Promise<NextResponse> => {
  const context = await getXuongContext(request);
  if (!context.ok) return jsonError(context.status, context.error);

  const { supabase, actor } = context;
  const today = getXuongToday();
  if (!canXuong(actor, "audit.view", { unitId: actor.unitId, today })) {
    return jsonError(403, "Bạn không có quyền xem nhật ký thay đổi.");
  }

  const url = new URL(request.url);
  const entityFilter = url.searchParams.get("entity")?.trim() || "";
  const rawLimit = Number(url.searchParams.get("limit") || "120");
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 120;

  let auditQuery = supabase
    .from("core_audit_log")
    .select("id, entity, entity_id, action, old_value, new_value, reason, created_at, created_by")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (entityFilter) {
    auditQuery = auditQuery.eq("entity", entityFilter);
  }

  const [auditRes, employeesRes, assignmentsRes] = await Promise.all([
    auditQuery,
    supabase.from("core_employees").select("id, full_name"),
    supabase.from("core_employee_assignments").select("employee_id, org_unit_id, valid_from, valid_to")
  ]);

  const failed = [auditRes, employeesRes, assignmentsRes].find((r) => r.error);
  if (failed?.error) return jsonError(500, failed.error.message);

  const employeeNameMap = new Map(
    (employeesRes.data ?? []).map((e) => [String(e.id), String(e.full_name)])
  );

  const currentUnitByEmployee = new Map<string, string>();
  const currentValidFrom = new Map<string, string>();
  for (const row of assignmentsRes.data ?? []) {
    const validFrom = String(row.valid_from);
    const validTo = row.valid_to ? String(row.valid_to) : null;
    if (!isActiveOn({ valid_from: validFrom, valid_to: validTo }, today)) continue;
    const empId = String(row.employee_id);
    const prev = currentValidFrom.get(empId);
    if (!prev || prev < validFrom) {
      currentValidFrom.set(empId, validFrom);
      currentUnitByEmployee.set(empId, String(row.org_unit_id));
    }
  }

  const fullWorkshopScope =
    hasXuongRole(actor, "admin", null, today) || isXuongManager(actor, today);

  const entries = (auditRes.data ?? [])
    .filter((row) => {
      if (fullWorkshopScope) return true;
      if (!actor.unitId) return row.created_by === actor.employeeId;
      const actorUnit = row.created_by ? currentUnitByEmployee.get(String(row.created_by)) : null;
      return actorUnit === actor.unitId || String(row.entity_id) === actor.unitId;
    })
    .map((row) => {
      const actorId = row.created_by ? String(row.created_by) : null;
      return {
        id: Number(row.id),
        at: String(row.created_at),
        actorId,
        actorName: actorId
          ? auditActorLabel(employeeNameMap.get(actorId) ?? actorId, row.new_value, (id) => employeeNameMap.get(id))
          : "Hệ thống",
        entity: String(row.entity),
        entityId: String(row.entity_id),
        action: String(row.action),
        oldValue: row.old_value ?? null,
        newValue: row.new_value ?? null,
        reason: row.reason ? String(row.reason) : null
      };
    });

  return NextResponse.json({
    ok: true,
    fullWorkshopScope,
    entries
  });
};
