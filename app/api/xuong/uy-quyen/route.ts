import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { writeXuongAudit } from "@/lib/xuong/audit";
import {
  buildDelegationView,
  canManageDelegation,
  delegationNotice,
  isRoleActiveOn,
  revokePlan,
  validateDelegation,
  type DelegationSourceRow
} from "@/lib/xuong/delegation";
import { asText, jsonError, readJson, withXuong } from "@/lib/xuong/leave/http";
import { notifyEmployees } from "@/lib/xuong/notify";
import { getXuongToday, unitHeadTitle } from "@/lib/xuong/permissions";
import type { XuongActor } from "@/lib/xuong/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Ủy quyền Đội trưởng / Tổ trưởng TC có thời hạn (docs/02 mục 3a).
 * GET: đơn vị người dùng quản lý ủy quyền + ủy quyền mình đang nhận.
 * POST: tạo. DELETE: thu hồi. Mọi thay đổi ghi core_audit_log và báo chuông.
 */

interface Loaded {
  readonly units: { id: string; name: string }[];
  readonly members: { id: string; fullName: string; title: string; unitId: string | null }[];
  readonly rows: DelegationSourceRow[];
  readonly officialHeads: Map<string, string[]>;
  readonly names: Map<string, string>;
}

const loadAll = async (supabase: SupabaseClient, today: string): Promise<Loaded> => {
  const [unitsRes, employeesRes, assignmentsRes, rolesRes] = await Promise.all([
    supabase.from("core_org_units").select("id, name, sort").eq("active", true).order("sort"),
    supabase.from("core_employees").select("id, full_name, title").eq("active", true),
    supabase.from("core_employee_assignments").select("employee_id, org_unit_id, valid_from, valid_to"),
    supabase
      .from("core_role_assignments")
      .select("id, employee_id, scope_unit_id, valid_from, valid_to, delegated_by, note")
      .eq("role", "unit_head")
  ]);
  const failed = [unitsRes, employeesRes, assignmentsRes, rolesRes].find((r) => r.error);
  if (failed?.error) throw new Error(failed.error.message);

  const unitOf = new Map<string, { unitId: string; from: string }>();
  for (const row of (assignmentsRes.data ?? []) as { employee_id: string; org_unit_id: string; valid_from: string; valid_to: string | null }[]) {
    if (!isRoleActiveOn({ validFrom: row.valid_from, validTo: row.valid_to }, today)) continue;
    const prev = unitOf.get(row.employee_id);
    if (!prev || prev.from < row.valid_from) unitOf.set(row.employee_id, { unitId: row.org_unit_id, from: row.valid_from });
  }
  const employees = (employeesRes.data ?? []) as { id: string; full_name: string; title: string }[];
  const names = new Map(employees.map((e) => [e.id, e.full_name]));
  const rows = (rolesRes.data ?? []) as DelegationSourceRow[];
  const officialHeads = new Map<string, string[]>();
  for (const row of rows) {
    if (row.delegated_by || !row.scope_unit_id) continue;
    if (!isRoleActiveOn({ validFrom: row.valid_from, validTo: row.valid_to }, today)) continue;
    officialHeads.set(row.scope_unit_id, [...(officialHeads.get(row.scope_unit_id) ?? []), row.employee_id]);
  }
  return {
    units: ((unitsRes.data ?? []) as { id: string; name: string }[]).map((u) => ({ id: u.id, name: u.name })),
    members: employees
      .map((e) => ({ id: e.id, fullName: e.full_name, title: e.title, unitId: unitOf.get(e.id)?.unitId ?? null }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName, "vi")),
    rows: rows.filter((row) => row.delegated_by),
    officialHeads,
    names
  };
};

const viewFor = (actor: XuongActor, today: string, data: Loaded) =>
  buildDelegationView({
    actor,
    today,
    units: data.units,
    members: data.members,
    rows: data.rows,
    officialHeads: data.officialHeads,
    nameOf: (id) => data.names.get(id),
    headTitleOf: unitHeadTitle
  });

export const GET = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const today = getXuongToday();
    return NextResponse.json(viewFor(actor, today, await loadAll(supabase, today)));
  });

interface PostBody {
  readonly unitId?: unknown;
  readonly employeeId?: unknown;
  readonly validFrom?: unknown;
  readonly validTo?: unknown;
  readonly note?: unknown;
}

export const POST = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<PostBody>(request);
    const today = getXuongToday();
    const unitId = asText(body?.unitId, 20).trim();
    const employeeId = asText(body?.employeeId, 20).trim();
    const validFrom = asText(body?.validFrom, 10).trim();
    const validTo = asText(body?.validTo, 10).trim();
    const note = asText(body?.note, 500).trim() || null;
    if (!canManageDelegation(actor, unitId, today)) {
      return jsonError(403, `Chỉ ${unitHeadTitle(unitId)} chính thức, Quản đốc hoặc quản trị được ủy quyền.`);
    }
    const data = await loadAll(supabase, today);
    const error = validateDelegation({
      actorId: actor.employeeId,
      unitId,
      employeeId,
      employeeUnitId: data.members.find((m) => m.id === employeeId)?.unitId ?? null,
      employeeIsOfficialHead: (data.officialHeads.get(unitId) ?? []).includes(employeeId),
      validFrom,
      validTo,
      existing: data.rows
        .filter((row) => row.scope_unit_id === unitId)
        .map((row) => ({ id: row.id, employeeId: row.employee_id, validFrom: row.valid_from, validTo: row.valid_to })),
      today
    });
    if (error) return jsonError(400, error);

    const inserted = await supabase
      .from("core_role_assignments")
      .insert({
        employee_id: employeeId,
        role: "unit_head",
        scope_unit_id: unitId,
        valid_from: validFrom,
        valid_to: validTo,
        delegated_by: actor.employeeId,
        note,
        created_by: actor.employeeId,
        updated_by: actor.employeeId
      })
      .select("id")
      .single();
    if (inserted.error || !inserted.data) return jsonError(500, inserted.error?.message ?? "Không tạo được ủy quyền.");
    const id = String((inserted.data as { id: string }).id);

    const audit = await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "core_role_assignments",
      entityId: id,
      action: "delegate",
      newValue: { employeeId, role: "unit_head", scopeUnitId: unitId, validFrom, validTo },
      reason: note
    });
    if (audit.error) return jsonError(500, `Đã ủy quyền nhưng chưa ghi được nhật ký: ${audit.error}`);

    const unitName = data.units.find((u) => u.id === unitId)?.name ?? unitId;
    const notifyError = await notifyEmployees(supabase, {
      employeeIds: [employeeId, ...(data.officialHeads.get(unitId) ?? [])],
      roles: [{ role: "manager" }],
      excludeId: actor.employeeId,
      entityId: null,
      notice: delegationNotice({
        kind: "granted",
        headTitle: unitHeadTitle(unitId),
        unitName,
        delegatorName: actor.fullName,
        employeeName: data.names.get(employeeId) ?? employeeId,
        validFrom,
        validTo
      })
    });
    if (notifyError) console.error("[xuong/uy-quyen] thông báo lỗi:", notifyError);

    return NextResponse.json({ ...viewFor(actor, today, await loadAll(supabase, today)), id });
  });

export const DELETE = (request: Request): Promise<NextResponse> =>
  withXuong(request, async ({ supabase, actor }) => {
    const body = await readJson<{ readonly id?: unknown; readonly reason?: unknown }>(request);
    const today = getXuongToday();
    const id = asText(body?.id, 60).trim();
    const reason = asText(body?.reason, 500).trim() || null;
    if (!id) return jsonError(400, "Thiếu mã ủy quyền.");
    const found = await supabase
      .from("core_role_assignments")
      .select("id, employee_id, role, scope_unit_id, valid_from, valid_to, delegated_by")
      .eq("id", id)
      .maybeSingle();
    if (found.error) return jsonError(500, found.error.message);
    const row = found.data as (DelegationSourceRow & { role: string }) | null;
    if (!row || row.role !== "unit_head" || !row.delegated_by || !row.scope_unit_id) {
      return jsonError(404, "Không tìm thấy ủy quyền này.");
    }
    const unitId = row.scope_unit_id;
    if (!canManageDelegation(actor, unitId, today)) return jsonError(403, "Bạn không thu hồi được ủy quyền của đơn vị này.");

    const plan = revokePlan({ validFrom: row.valid_from, validTo: row.valid_to }, today);
    if (plan.kind === "ended") return jsonError(409, "Ủy quyền này đã hết hạn.");
    const result =
      plan.kind === "delete"
        ? await supabase.from("core_role_assignments").delete().eq("id", id)
        : await supabase.from("core_role_assignments").update({ valid_to: plan.validTo, updated_by: actor.employeeId }).eq("id", id);
    if (result.error) return jsonError(500, result.error.message);

    const audit = await writeXuongAudit(supabase, {
      actorId: actor.employeeId,
      entity: "core_role_assignments",
      entityId: id,
      action: "revoke_delegation",
      oldValue: { employeeId: row.employee_id, scopeUnitId: unitId, validFrom: row.valid_from, validTo: row.valid_to },
      newValue: plan.kind === "delete" ? { deleted: true } : { validTo: plan.validTo },
      reason
    });
    if (audit.error) return jsonError(500, `Đã thu hồi nhưng chưa ghi được nhật ký: ${audit.error}`);

    const data = await loadAll(supabase, today);
    const notifyError = await notifyEmployees(supabase, {
      employeeIds: [row.employee_id],
      excludeId: actor.employeeId,
      notice: delegationNotice({
        kind: "revoked",
        headTitle: unitHeadTitle(unitId),
        unitName: data.units.find((u) => u.id === unitId)?.name ?? unitId,
        delegatorName: actor.fullName,
        employeeName: data.names.get(row.employee_id) ?? row.employee_id,
        validFrom: row.valid_from,
        validTo: row.valid_to
      })
    });
    if (notifyError) console.error("[xuong/uy-quyen] thông báo lỗi:", notifyError);
    return NextResponse.json(viewFor(actor, today, data));
  });
